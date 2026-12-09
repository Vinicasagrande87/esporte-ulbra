// Testes das regras de negocio da agenda: reserva publica (nome/telefone), equipe, mensalistas,
// horario de funcionamento, faixas de preco, expiracao de pendentes e historico
const request = require('supertest'); // simula requisicoes HTTP contra o app
const app = require('../src/app'); // aplicacao Express configurada
const {
  db,
  prepararBanco,
  limparBanco,
  criarEstabelecimento,
  criarUsuario,
  criarQuadra,
  criarMensalista,
  gerarTokenTeste,
} = require('./setup');

// Data fixa no futuro para as reservas de teste nao virarem "passado" com o tempo (2099-06-10 e quarta)
const DATA_FUTURA = '2099-06-10';
const CLIENTE = { nome: 'Maria da Silva', telefone: '(51) 99999-8888' };

// Pede uma reserva pelo site (sem login)
function reservarPeloSite(dados) {
  return request(app).post('/api/reservas/publica').send({ ...CLIENTE, ...dados });
}

beforeAll(async () => {
  await prepararBanco();
});

beforeEach(async () => {
  await limparBanco();
  await criarEstabelecimento();
});

afterAll(async () => {
  await db.destroy();
});

describe('Reserva pelo site (cliente avulso, sem conta)', () => {
  it('cria reserva pendente com nome/telefone, valor e sinal, e devolve o codigo do link', async () => {
    await db('estabelecimentos').where({ id: 1 }).update({ percentual_sinal: 30 });
    const quadra = await criarQuadra({ valor_hora: 100 });

    const resposta = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '12:00' });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toMatchObject({ status: 'pendente', valor_cobrado: 200, valor_sinal: 60, nome_cliente: 'Maria da Silva' });
    expect(resposta.body.codigo).toMatch(/^[0-9a-f]{12}$/);

    const noBanco = await db('reservas').first();
    expect(noBanco.telefone_visitante).toBe('51999998888'); // so digitos
  });

  it('exige nome completo e telefone com DDD', async () => {
    const quadra = await criarQuadra();
    const base = { quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' };

    expect((await reservarPeloSite({ ...base, nome: 'Maria' })).status).toBe(400);
    expect((await reservarPeloSite({ ...base, telefone: '9999' })).status).toBe(400);
  });

  it('acompanha e cancela pelo link enquanto esta pendente', async () => {
    const quadra = await criarQuadra();
    const criada = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    const consulta = await request(app).get(`/api/reservas/publica/${criada.body.codigo}`);
    expect(consulta.status).toBe(200);
    expect(consulta.body.status).toBe('pendente');
    expect(consulta.body.telefone_visitante).toBeUndefined(); // o link nao expoe dados internos

    const cancelada = await request(app).patch(`/api/reservas/publica/${criada.body.codigo}/cancelar`);
    expect(cancelada.status).toBe(200);
    expect(cancelada.body.status).toBe('cancelada');

    // o horario volta a ficar livre e pode ser reservado de novo (nao bate no indice unico)
    const denovo = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    expect(denovo.status).toBe(201);
  });

  it('nao cancela pelo link uma reserva ja confirmada', async () => {
    const quadra = await criarQuadra();
    const criada = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    await db('reservas').update({ status: 'confirmada' });

    const resposta = await request(app).patch(`/api/reservas/publica/${criada.body.codigo}/cancelar`);
    expect(resposta.status).toBe(409);
  });

  it('pendente ja ocupa o horario e conflito de horario e recusado', async () => {
    const quadra = await criarQuadra();
    await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    const conflito = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:30', hora_fim: '11:30', telefone: '51911112222' });
    expect(conflito.status).toBe(409);

    const encostada = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '11:00', hora_fim: '12:00', telefone: '51911112222' });
    expect(encostada.status).toBe(201);
  });

  it('respeita o horario de funcionamento e as excecoes por data', async () => {
    const quadra = await criarQuadra({ abertura: '08:00', fechamento: '20:00' });
    const base = { quadra_id: quadra.id, data: DATA_FUTURA };

    expect((await reservarPeloSite({ ...base, hora_inicio: '07:00', hora_fim: '08:00' })).status).toBe(400);
    expect((await reservarPeloSite({ ...base, hora_inicio: '19:00', hora_fim: '21:00' })).status).toBe(400);

    // feriado: todas as quadras fechadas naquele dia
    await db('excecoes_horario').insert({ data: DATA_FUTURA, quadra_id: null, fechado: true, motivo: 'Feriado' });
    const fechado = await reservarPeloSite({ ...base, hora_inicio: '10:00', hora_fim: '11:00' });
    expect(fechado.status).toBe(400);
    expect(fechado.body.erro).toContain('Feriado');

    // dia da semana sem horario cadastrado = fechado (2099-06-10 e quarta = 3)
    await db('excecoes_horario').del();
    await db('horarios_funcionamento').where({ quadra_id: quadra.id, dia_semana: 3 }).del();
    expect((await reservarPeloSite({ ...base, hora_inicio: '10:00', hora_fim: '11:00' })).status).toBe(400);
  });

  it('cobra pelas faixas de preco do horario (e o preco base fora delas)', async () => {
    const quadra = await criarQuadra({ valor_hora: 100 });
    // quarta (3) das 18h as 23h custa R$ 150/h
    await db('faixas_preco').insert({ quadra_id: quadra.id, dia_semana: 3, hora_inicio: '18:00', hora_fim: '23:00', valor_hora: 150 });

    const resposta = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '17:00', hora_fim: '19:00' });
    expect(resposta.body.valor_cobrado).toBe(250); // 1h a 100 + 1h a 150

    const grade = await request(app).get('/api/reservas/disponibilidade').query({ quadra_id: quadra.id, data: DATA_FUTURA });
    const slot = (h) => grade.body.slots.find((s) => s.hora_inicio === h);
    expect(slot('16:00')).toMatchObject({ valor: 100, livre: true });
    expect(slot('20:00')).toMatchObject({ valor: 150, livre: true });
    expect(slot('17:00')).toMatchObject({ livre: false, status: 'pendente' });
    expect(slot('17:00').reserva).toBeUndefined(); // visitante nao ve quem reservou
  });

  it('rejeita horario fora do formato HH:MM, data inexistente e reserva no passado', async () => {
    const quadra = await criarQuadra();
    expect((await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '7:00', hora_fim: '10:00' })).status).toBe(400);
    expect((await reservarPeloSite({ quadra_id: quadra.id, data: '2099-02-31', hora_inicio: '10:00', hora_fim: '11:00' })).status).toBe(400);
    expect((await reservarPeloSite({ quadra_id: quadra.id, data: '2020-01-01', hora_inicio: '10:00', hora_fim: '11:00' })).status).toBe(400);
  });

  it('usa o horario de Brasilia para decidir o que e passado (servidor da Vercel roda em UTC)', async () => {
    // 19:00 em UTC = 16:00 em Brasilia: reservar as 18:00 do mesmo dia ainda e futuro
    jest.useFakeTimers({ now: new Date('2026-12-08T19:00:00Z'), doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'clearImmediate', 'queueMicrotask'] });
    try {
      const quadra = await criarQuadra();
      expect((await reservarPeloSite({ quadra_id: quadra.id, data: '2026-12-08', hora_inicio: '18:00', hora_fim: '19:00' })).status).toBe(201);
      expect((await reservarPeloSite({ quadra_id: quadra.id, data: '2026-12-08', hora_inicio: '15:00', hora_fim: '16:00' })).status).toBe(400);
    } finally {
      jest.useRealTimers();
    }
  });

  it('limita quantas reservas pendentes um mesmo telefone pode acumular', async () => {
    const quadra = await criarQuadra();
    for (let hora = 8; hora < 13; hora++) { // 5 pendentes = o limite
      const inicio = `${String(hora).padStart(2, '0')}:00`;
      const fim = `${String(hora + 1).padStart(2, '0')}:00`;
      expect((await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: inicio, hora_fim: fim })).status).toBe(201);
    }
    const excedente = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '14:00', hora_fim: '15:00' });
    expect(excedente.status).toBe(429);
  });

  it('pendente que ninguem confirma expira e libera o horario', async () => {
    await db('estabelecimentos').where({ id: 1 }).update({ horas_expiracao_pendente: 2 });
    const quadra = await criarQuadra();
    await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    // simula que a reserva foi criada 3h atras
    await db('reservas').update({ created_at: new Date(Date.now() - 3 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19) });

    const grade = await request(app).get('/api/reservas/disponibilidade').query({ quadra_id: quadra.id, data: DATA_FUTURA });
    expect(grade.body.slots.find((s) => s.hora_inicio === '10:00').livre).toBe(true);

    const reserva = await db('reservas').first();
    expect(reserva.status).toBe('cancelada');
    expect(reserva.motivo_cancelamento).toContain('expirada');
  });
});

describe('Reservas pela equipe', () => {
  it('equipe lanca reserva ja confirmada, com valor combinado, e a grade mostra quem reservou', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const token = gerarTokenTeste(funcionario);
    const quadra = await criarQuadra({ valor_hora: 100 });

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', ...CLIENTE, valor_cobrado: 80 });
    expect(criada.status).toBe(201);
    expect(criada.body).toMatchObject({ status: 'confirmada', valor_cobrado: 80, valor_sinal: 0 });

    const agenda = await request(app).get('/api/reservas/agenda').set('Authorization', `Bearer ${token}`).query({ data: DATA_FUTURA });
    expect(agenda.status).toBe(200);
    const slot = agenda.body.colunas[0].slots.find((s) => s.hora_inicio === '10:00');
    expect(slot.reserva.nome_cliente).toBe('Maria da Silva');
  });

  it('confirma, marca pagamento, edita horario e cancela, registrando tudo no historico', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);
    const quadra = await criarQuadra({ valor_hora: 100 });
    const criada = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });
    const { id } = await db('reservas').first();

    const confirmada = await request(app).patch(`/api/reservas/${id}/confirmar`).set('Authorization', `Bearer ${token}`);
    expect(confirmada.body.status).toBe('confirmada');

    const paga = await request(app).patch(`/api/reservas/${id}/pagamento`).set('Authorization', `Bearer ${token}`).send({ status_pagamento: 'pago', forma_pagamento: 'pix' });
    expect(paga.body.status_pagamento).toBe('pago');

    const editada = await request(app).patch(`/api/reservas/${id}`).set('Authorization', `Bearer ${token}`).send({ hora_inicio: '14:00', hora_fim: '16:00' });
    expect(editada.status).toBe(200);
    expect(editada.body).toMatchObject({ hora_inicio: '14:00', hora_fim: '16:00', valor_cobrado: 200 });

    const cancelada = await request(app).patch(`/api/reservas/${id}/cancelar`).set('Authorization', `Bearer ${token}`).send({ motivo: 'chuva' });
    expect(cancelada.body.status).toBe('cancelada');
    const denovo = await request(app).patch(`/api/reservas/${id}/cancelar`).set('Authorization', `Bearer ${token}`);
    expect(denovo.status).toBe(409);

    const historico = await request(app).get('/api/historico').set('Authorization', `Bearer ${token}`);
    const acoes = historico.body.map((h) => h.acao);
    expect(acoes).toEqual(expect.arrayContaining(['reserva.criada', 'reserva.confirmada', 'reserva.pagamento', 'reserva.alterada', 'reserva.cancelada']));
    expect(criada.body.codigo).toBeDefined();
  });

  it('rotas da equipe exigem login', async () => {
    expect((await request(app).get('/api/reservas')).status).toBe(401);
    expect((await request(app).get('/api/reservas/agenda').query({ data: DATA_FUTURA })).status).toBe(401);
  });
});

describe('Mensalistas', () => {
  it('equipe cadastra mensalista e reserva varias datas do mes de uma vez, pulando as com conflito', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const token = gerarTokenTeste(funcionario);
    const quadra = await criarQuadra({ valor_hora: 100 });

    const mensalista = await request(app)
      .post('/api/mensalistas')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Time do Pedro Alves', telefone: '51 98888-7777' });
    expect(mensalista.status).toBe(201);

    // uma das quartas ja esta ocupada por outra pessoa
    await reservarPeloSite({ quadra_id: quadra.id, data: '2099-06-17', hora_inicio: '20:00', hora_fim: '21:00' });

    const lote = await request(app)
      .post('/api/reservas/lote')
      .set('Authorization', `Bearer ${token}`)
      .send({
        mensalista_id: mensalista.body.id,
        quadra_id: quadra.id,
        hora_inicio: '20:00',
        hora_fim: '21:00',
        datas: ['2099-06-03', '2099-06-10', '2099-06-17', '2099-06-24'],
        valor_cobrado: 70,
      });
    expect(lote.status).toBe(201);
    expect(lote.body.criadas).toHaveLength(3);
    expect(lote.body.criadas[0]).toMatchObject({ status: 'confirmada', valor_cobrado: 70, nome_cliente: 'Time do Pedro Alves' });
    expect(lote.body.puladas).toEqual([{ data: '2099-06-17', motivo: expect.stringContaining('Já existe') }]);

    const resumo = await request(app).get('/api/mensalistas').set('Authorization', `Bearer ${token}`).query({ mes: '2099-06' });
    expect(resumo.body[0]).toMatchObject({ reservas_mes: 3, total_mes: 210, pago_mes: 0, a_receber_mes: 210 });
  });

  it('site nao consegue reservar em nome de mensalista', async () => {
    const quadra = await criarQuadra();
    const mensalista = await criarMensalista();
    const resposta = await reservarPeloSite({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', mensalista_id: mensalista.id });
    // o campo e ignorado na rota publica: vira uma reserva avulsa comum, pendente
    expect(resposta.status).toBe(201);
    expect((await db('reservas').first()).mensalista_id).toBeNull();
  });
});

describe('Horarios e precos (admin)', () => {
  it('admin muda o horario semanal de todas as quadras e cria faixa de preco', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);
    const quadra = await criarQuadra();
    await criarQuadra();

    const dias = [0, 1, 2, 3, 4, 5, 6].map((d) =>
      d === 0 ? { dia_semana: d, aberto: false } : { dia_semana: d, aberto: true, hora_abertura: '09:00', hora_fechamento: '24:00' }
    );
    const horario = await request(app).put(`/api/horarios/${quadra.id}`).set('Authorization', `Bearer ${token}`).send({ dias, aplicar_todas: true });
    expect(horario.status).toBe(200);
    expect(await db('horarios_funcionamento').count('id as total').first()).toMatchObject({ total: 12 }); // 6 dias x 2 quadras

    const grade = await request(app).get('/api/reservas/disponibilidade').query({ quadra_id: quadra.id, data: DATA_FUTURA });
    expect(grade.body.slots[0].hora_inicio).toBe('09:00');
    expect(grade.body.slots.at(-1)).toMatchObject({ hora_inicio: '23:00', hora_fim: '24:00' });

    const faixa = await request(app)
      .post('/api/precos')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, dias_semana: [1, 2, 3, 4, 5], hora_inicio: '18:00', hora_fim: '24:00', valor_hora: 130 });
    expect(faixa.status).toBe(201);
    expect(faixa.body).toHaveLength(5);

    const sobreposta = await request(app)
      .post('/api/precos')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, dias_semana: [3], hora_inicio: '20:00', hora_fim: '22:00', valor_hora: 200 });
    expect(sobreposta.status).toBe(409);
  });

  it('funcionario nao altera horarios nem precos', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const quadra = await criarQuadra();
    const resposta = await request(app)
      .put(`/api/horarios/${quadra.id}`)
      .set('Authorization', `Bearer ${gerarTokenTeste(funcionario)}`)
      .send({ dias: [] });
    expect(resposta.status).toBe(403);
  });
});
