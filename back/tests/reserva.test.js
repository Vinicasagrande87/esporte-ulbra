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
