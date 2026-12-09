// Testes das regras de negocio da agenda (conflito de horario, manutencao, permissao de cancelamento)
const request = require('supertest'); // simula requisicoes HTTP contra o app
const app = require('../src/app'); // aplicacao Express configurada
const {
  db,
  prepararBanco,
  limparBanco,
  criarEstabelecimento,
  criarUsuario,
  criarQuadra,
  gerarTokenTeste,
} = require('./setup'); // helpers de teste

// Data fixa no futuro para as reservas de teste nao virarem "passado" com o tempo
const DATA_FUTURA = '2099-06-10';

beforeAll(async () => {
  await prepararBanco(); // aplica as migrations no banco de teste
});

beforeEach(async () => {
  await limparBanco(); // comeca cada teste com o banco zerado
  await criarEstabelecimento(); // recria o estabelecimento base
});

afterAll(async () => {
  await db.destroy(); // fecha a conexao com o banco ao final dos testes
});

describe('POST /api/reservas', () => {
  it('cria uma reserva avulsa com sucesso', async () => {
    const cliente = await criarUsuario({ role: 'cliente' }); // usuario que vai reservar
    const quadra = await criarQuadra({ valor_hora: 100 }); // quadra de teste com valor_hora = 100
    const token = gerarTokenTeste(cliente); // token de autenticacao do cliente

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(201); // 201 = reserva criada
    expect(resposta.body.valor_cobrado).toBe(100); // 1 hora inteira ao valor_hora da quadra
  });

  it('reserva do cliente nasce pendente, com o sinal calculado pelo % do estabelecimento', async () => {
    await db('estabelecimentos').where({ id: 1 }).update({ percentual_sinal: 30 }); // sinal de 30%
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra({ valor_hora: 100 });

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${gerarTokenTeste(cliente)}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '12:00' });

    expect(resposta.status).toBe(201);
    expect(resposta.body.status).toBe('pendente'); // aguarda o admin confirmar
    expect(resposta.body.valor_cobrado).toBe(200); // 2h x 100
    expect(resposta.body.valor_sinal).toBe(60); // 30% de 200
  });

  it('reserva criada pelo admin ja nasce confirmada', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${gerarTokenTeste(admin)}`)
      .send({ quadra_id: quadra.id, usuario_id: cliente.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(201);
    expect(resposta.body.status).toBe('confirmada');
    expect(resposta.body.usuario_id).toBe(cliente.id); // reservou em nome do cliente
  });

  it('rejeita reserva sem login (reservar exige cadastro)', async () => {
    const quadra = await criarQuadra();

    const resposta = await request(app)
      .post('/api/reservas')
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', nome: 'Maria' });

    expect(resposta.status).toBe(401);
  });

  it('reserva pendente ja ocupa o horario', async () => {
    const cliente = await criarUsuario({ role: 'cliente', email: 'a@teste.com' });
    const outro = await criarUsuario({ role: 'cliente', email: 'b@teste.com' });
    const quadra = await criarQuadra();

    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${gerarTokenTeste(cliente)}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${gerarTokenTeste(outro)}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(409);
  });

  it('rejeita reserva com horario que ja conflita com outra existente (regra de negocio)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    // Primeira reserva ocupa das 10h as 11h
    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    // Segunda reserva tenta um horario que sobrepoe parcialmente (10:30 as 11:30)
    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:30', hora_fim: '11:30' });

    expect(resposta.status).toBe(409); // 409 = conflito de horario
  });

  it('rejeita reserva em quadra que esta em periodo de manutencao (regra de negocio)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();

    // Admin cadastra uma manutencao cobrindo o dia da reserva
    await db('manutencoes').insert({
      quadra_id: quadra.id,
      data_inicio: DATA_FUTURA,
      data_fim: DATA_FUTURA,
      tipo: 'preventiva',
      valor_gasto: 0,
    });

    const tokenCliente = gerarTokenTeste(cliente);
    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(409); // 409 = quadra bloqueada por manutencao
    expect(admin).toBeDefined(); // apenas para deixar claro que o admin existe no cenario
  });

  it('permite reservas encostadas (uma termina exatamente quando a outra comeca)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const primeira = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    expect(primeira.status).toBe(201);

    // comeca exatamente quando a primeira termina (11:00) - nao deve ser tratado como conflito
    const segunda = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '11:00', hora_fim: '12:00' });
    expect(segunda.status).toBe(201);
  });

  it('rejeita reserva com hora_fim igual a hora_inicio (regra de negocio 3)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '10:00' });

    expect(resposta.status).toBe(400);
  });

  it('rejeita reserva em quadra inativa (regra de negocio 1)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    await db('quadras').where({ id: quadra.id }).update({ ativa: false });
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(400);
  });

  it('admin cria reserva em nome de outro usuario (atendimento por telefone)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const tokenAdmin = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', usuario_id: cliente.id });

    expect(resposta.status).toBe(201);
    expect(resposta.body.usuario_id).toBe(cliente.id); // a reserva fica em nome do cliente, nao do admin
  });

  it('cliente comum nao consegue criar reserva em nome de outro usuario (usuario_id e ignorado)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const outroUsuario = await criarUsuario({ role: 'cliente', email: 'vitima@teste.com' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', usuario_id: outroUsuario.id });

    expect(resposta.status).toBe(201);
    expect(resposta.body.usuario_id).toBe(cliente.id); // ignora o usuario_id enviado, usa quem esta logado
  });

  it('rejeita reserva para uma data/hora que ja passou (regra de negocio)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: '2020-01-01', hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(400); // 400 = requisicao invalida (data no passado)
  });

  it('usa o horario de Brasilia para decidir o que e passado (servidor da Vercel roda em UTC)', async () => {
    // 19:00 em UTC = 16:00 em Brasilia: reservar as 18:00 do mesmo dia ainda e futuro
    jest.useFakeTimers({ now: new Date('2026-12-08T19:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'queueMicrotask'] });
    try {
      const cliente = await criarUsuario({ role: 'cliente' });
      const quadra = await criarQuadra();
      const token = gerarTokenTeste(cliente);

      const futura = await request(app)
        .post('/api/reservas')
        .set('Authorization', `Bearer ${token}`)
        .send({ quadra_id: quadra.id, data: '2026-12-08', hora_inicio: '18:00', hora_fim: '19:00' });
      expect(futura.status).toBe(201);

      const passada = await request(app)
        .post('/api/reservas')
        .set('Authorization', `Bearer ${token}`)
        .send({ quadra_id: quadra.id, data: '2026-12-08', hora_inicio: '15:00', hora_fim: '16:00' });
      expect(passada.status).toBe(400);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejeita horario fora do formato HH:MM e data inexistente', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const semZero = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '7:00', hora_fim: '10:00' });
    expect(semZero.status).toBe(400);

    const dataInexistente = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: '2099-02-31', hora_inicio: '10:00', hora_fim: '11:00' });
    expect(dataInexistente.status).toBe(400);
  });

  it('limita quantas reservas pendentes um cliente pode acumular', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    for (let hora = 8; hora < 18; hora++) { // 10 reservas pendentes = o limite
      const inicio = `${String(hora).padStart(2, '0')}:00`;
      const fim = `${String(hora + 1).padStart(2, '0')}:00`;
      const criada = await request(app)
        .post('/api/reservas')
        .set('Authorization', `Bearer ${token}`)
        .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: inicio, hora_fim: fim });
      expect(criada.status).toBe(201);
    }

    const excedente = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '18:00', hora_fim: '19:00' });
    expect(excedente.status).toBe(429);
  });
});

describe('PATCH /api/reservas/:id/cancelar', () => {
  it('permite que o dono da reserva a cancele', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '14:00', hora_fim: '15:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.status).toBe('cancelada'); // status deve mudar para cancelada
  });

  it('impede que um cliente cancele reserva de outro cliente (regra de negocio)', async () => {
    const donoDaReserva = await criarUsuario({ role: 'cliente', email: 'dono@teste.com' });
    const outroCliente = await criarUsuario({ role: 'cliente', email: 'outro@teste.com' });
    const quadra = await criarQuadra();
    const tokenDono = gerarTokenTeste(donoDaReserva);
    const tokenOutro = gerarTokenTeste(outroCliente);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenDono}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '16:00', hora_fim: '17:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenOutro}`); // outro cliente tentando cancelar

    expect(resposta.status).toBe(403); // 403 = sem permissao
  });

  it('permite que o admin cancele reserva de qualquer cliente', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '18:00', hora_fim: '19:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenAdmin}`);

    expect(resposta.status).toBe(200); // admin pode cancelar reserva de qualquer cliente
  });

  it('nao cancela de novo uma reserva ja cancelada', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '14:00', hora_fim: '15:00' });
    await request(app).patch(`/api/reservas/${criada.body.id}/cancelar`).set('Authorization', `Bearer ${token}`);

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(409);
  });

  it('cliente nao cancela reserva que ja passou', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);
    const [id] = await db('reservas').insert({ // inserida direto: pela API nao da para criar no passado
      quadra_id: quadra.id,
      usuario_id: cliente.id,
      data: '2020-01-01',
      hora_inicio: '10:00',
      hora_fim: '11:00',
      status: 'confirmada',
      status_pagamento: 'pago',
      valor_cobrado: 100,
    });

    const resposta = await request(app)
      .patch(`/api/reservas/${id}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(400);
  });
});

describe('PATCH /api/reservas/:id/confirmar', () => {
  async function criarPendente() {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);
    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    return { reserva: criada.body, token };
  }

  it('admin confirma uma reserva pendente', async () => {
    const { reserva } = await criarPendente();
    const admin = await criarUsuario({ role: 'admin' });

    const resposta = await request(app)
      .patch(`/api/reservas/${reserva.id}/confirmar`)
      .set('Authorization', `Bearer ${gerarTokenTeste(admin)}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.status).toBe('confirmada');
  });

  it('cliente nao consegue confirmar a propria reserva', async () => {
    const { reserva, token } = await criarPendente();

    const resposta = await request(app)
      .patch(`/api/reservas/${reserva.id}/confirmar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(403);
  });

  it('nao confirma reserva cancelada (admin ja recusou)', async () => {
    const { reserva } = await criarPendente();
    const admin = await criarUsuario({ role: 'admin' });
    const tokenAdmin = gerarTokenTeste(admin);

    await request(app).patch(`/api/reservas/${reserva.id}/cancelar`).set('Authorization', `Bearer ${tokenAdmin}`);
    const resposta = await request(app)
      .patch(`/api/reservas/${reserva.id}/confirmar`)
      .set('Authorization', `Bearer ${tokenAdmin}`);

    expect(resposta.status).toBe(409);
  });
});

describe('GET /api/reservas/disponibilidade', () => {
  it('nao expoe dados de quem reservou para quem nao esta logado', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();

    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${gerarTokenTeste(cliente)}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    const resposta = await request(app).get(`/api/reservas/disponibilidade?quadra_id=${quadra.id}&data=${DATA_FUTURA}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.ocupados).toEqual([{ hora_inicio: '10:00', hora_fim: '11:00', status: 'pendente' }]);
  });
});

describe('PATCH /api/recorrencias/:id/cancelar', () => {
  it('impede que um cliente encerre o horario fixo de outro cliente', async () => {
    const dono = await criarUsuario({ role: 'cliente', email: 'dono@teste.com' });
    const outro = await criarUsuario({ role: 'cliente', email: 'outro@teste.com' });
    const quadra = await criarQuadra();

    const criada = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${gerarTokenTeste(dono)}`)
      .send({ quadra_id: quadra.id, dia_semana: 2, hora_inicio: '20:00', hora_fim: '21:00', data_inicio: DATA_FUTURA, data_fim: '2099-07-10' });

    expect(criada.status).toBe(201);
    expect(criada.body.ocorrencias_criadas.every((r) => r.status === 'pendente')).toBe(true);

    const resposta = await request(app)
      .patch(`/api/recorrencias/${criada.body.recorrencia.id}/cancelar`)
      .set('Authorization', `Bearer ${gerarTokenTeste(outro)}`);

    expect(resposta.status).toBe(403);
  });
});

describe('Aviso de reservas novas para o admin (sino no topo das telas do admin)', () => {
  it('lista o detalhe (dia, horario, quadra, nome/contato) das reservas nao visualizadas', async () => {
    const cliente = await criarUsuario({ role: 'cliente', email: 'joana@teste.com' });
    // forca um nome/telefone conhecidos pra conferir no detalhe (o helper gera nome generico)
    await db('usuarios').where({ id: cliente.id }).update({ nome: 'Joana Cliente', telefone: '51911112222' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    // reserva de cliente logado
    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '09:00', hora_fim: '10:00' });

    // reserva antiga de visitante sem login (de antes de reservar exigir cadastro): hoje a API
    // recusa reserva sem conta, entao ela e inserida direto no banco, como as que ja existem em producao
    await db('reservas').insert({
      quadra_id: quadra.id,
      usuario_id: null,
      nome_visitante: 'Marcos Visitante',
      telefone_visitante: '51933334444',
      email_visitante: 'marcos@teste.com',
      endereco_visitante: 'Rua Teste, 1',
      data: DATA_FUTURA,
      hora_inicio: '13:00',
      hora_fim: '14:00',
      status: 'confirmada',
      status_pagamento: 'pendente',
      valor_cobrado: 100,
    });

    const resposta = await request(app).get('/api/reservas/nao-visualizadas').set('Authorization', `Bearer ${tokenAdmin}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body).toHaveLength(2);

    const daJoana = resposta.body.find((r) => r.hora_inicio === '09:00');
    expect(daJoana.nome).toBe('Joana Cliente');
    expect(daJoana.telefone).toBe('51911112222');
    expect(daJoana.quadra_nome).toBe(quadra.nome);

    const doMarcos = resposta.body.find((r) => r.hora_inicio === '13:00');
    expect(doMarcos.nome).toBe('Marcos Visitante');
    expect(doMarcos.telefone).toBe('51933334444');
  });

  it('bloqueia cliente comum de acessar o detalhe das reservas nao visualizadas', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app).get('/api/reservas/nao-visualizadas').set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(403);
  });
});

describe('Aviso de reservas novas para o admin (badge da Agenda Geral)', () => {
  it('conta reservas nao visualizadas e zera a contagem depois de marcar como visualizadas', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '09:00', hora_fim: '10:00' });

    const contagemAntes = await request(app)
      .get('/api/reservas/nao-visualizadas/contagem')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(contagemAntes.body.total).toBe(1); // a reserva recem-criada ainda nao foi vista

    const marcar = await request(app)
      .patch('/api/reservas/marcar-visualizadas')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(marcar.status).toBe(200);

    const contagemDepois = await request(app)
      .get('/api/reservas/nao-visualizadas/contagem')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(contagemDepois.body.total).toBe(0); // zerou apos o admin "ver" a agenda
  });

  it('reserva cancelada nao conta no aviso do admin', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '11:00', hora_fim: '12:00' });

    await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenCliente}`);

    const contagem = await request(app)
      .get('/api/reservas/nao-visualizadas/contagem')
      .set('Authorization', `Bearer ${tokenAdmin}`);
    expect(contagem.body.total).toBe(0);
  });

  it('bloqueia cliente comum de acessar a contagem de reservas nao visualizadas', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const tokenCliente = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .get('/api/reservas/nao-visualizadas/contagem')
      .set('Authorization', `Bearer ${tokenCliente}`);

    expect(resposta.status).toBe(403);
  });
});

describe('/api/configuracao', () => {
  it('admin define o % do sinal e a chave pix; cliente consegue ler', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });

    const alterada = await request(app)
      .put('/api/configuracao')
      .set('Authorization', `Bearer ${gerarTokenTeste(admin)}`)
      .send({ percentual_sinal: 50, chave_pix: 'pix@quadras.com' });
    expect(alterada.status).toBe(200);

    const lida = await request(app).get('/api/configuracao').set('Authorization', `Bearer ${gerarTokenTeste(cliente)}`);
    expect(lida.body).toEqual({ percentual_sinal: 50, chave_pix: 'pix@quadras.com' });
  });

  it('cliente nao altera a configuracao', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const resposta = await request(app)
      .put('/api/configuracao')
      .set('Authorization', `Bearer ${gerarTokenTeste(cliente)}`)
      .send({ percentual_sinal: 0 });
    expect(resposta.status).toBe(403);
  });
});
