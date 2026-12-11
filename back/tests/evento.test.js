// Testes dos eventos: quadras e estadio reservados pela Ulbra ficam fora da locacao
const request = require('supertest');
const app = require('../src/app');
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarQuadra, criarUsuario, gerarTokenTeste } = require('./setup');

const DIA = '2099-06-10';
let token;
let quadra;
let outra;

beforeAll(async () => {
  await prepararBanco();
});

beforeEach(async () => {
  await limparBanco();
  await criarEstabelecimento();
  token = gerarTokenTeste(await criarUsuario({ role: 'admin' }));
  quadra = await criarQuadra();
  outra = await criarQuadra();
});

afterAll(async () => {
  await db.destroy();
});

const criarEvento = (dados) => request(app).post('/api/eventos').set('Authorization', `Bearer ${token}`).send(dados);
const disponibilidade = (q, data = DIA) => request(app).get('/api/reservas/disponibilidade').query({ quadra_id: q.id, data });
const pedirReserva = (q, horaInicio, horaFim, data = DIA) =>
  request(app).post('/api/reservas/publica').send({ quadra_id: q.id, data, hora_inicio: horaInicio, hora_fim: horaFim, nome: 'Maria da Silva', telefone: '51999998888' });

describe('Eventos', () => {
  it('evento de dia todo fecha a quadra no site e recusa reserva', async () => {
    const criado = await criarEvento({ nome: 'Jogos Universitarios', data_inicio: DIA, dia_todo: true, quadra_ids: [quadra.id] });
    expect(criado.status).toBe(201);
    expect(criado.body.quadras).toEqual([{ id: quadra.id, nome: 'Quadra Teste' }]);

    const grade = await disponibilidade(quadra);
    expect(grade.body.aberto).toBe(false);
    expect(grade.body.motivo).toContain('Jogos Universitarios');
    expect(grade.body.slots.every((s) => !s.livre)).toBe(true);

    expect((await pedirReserva(quadra, '10:00', '11:00')).status).toBe(409);
    expect((await disponibilidade(outra)).body.aberto).toBe(true); // a outra quadra segue livre
  });

  it('evento com horario bloqueia so aquele horario, em todos os dias do periodo', async () => {
    await criarEvento({ nome: 'Torneio', data_inicio: DIA, data_fim: '2099-06-12', hora_inicio: '18:00', hora_fim: '21:00', quadra_ids: [quadra.id] });

    const grade = await disponibilidade(quadra, '2099-06-11');
    expect(grade.body.aberto).toBe(true);
    const slot = (h) => grade.body.slots.find((s) => s.hora_inicio === h);
    expect(slot('17:00').livre).toBe(true);
    expect(slot('18:00')).toMatchObject({ livre: false, status: 'evento' });
    expect(slot('20:00').livre).toBe(false);
    expect(slot('21:00').livre).toBe(true);

    expect((await pedirReserva(quadra, '20:00', '22:00', '2099-06-12')).status).toBe(409);
    expect((await pedirReserva(quadra, '21:00', '22:00', '2099-06-12')).status).toBe(201);
    expect((await pedirReserva(quadra, '19:00', '20:00', '2099-06-13')).status).toBe(201); // depois do periodo
  });

  it('a equipe tambem nao lanca reserva por cima do evento', async () => {
    await criarEvento({ nome: 'Formatura', data_inicio: DIA, hora_inicio: '08:00', hora_fim: '12:00', quadra_ids: [quadra.id] });
    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DIA, hora_inicio: '09:00', hora_fim: '10:00', nome: 'Joao Souza', telefone: '51988887777' });
    expect(resposta.status).toBe(409);
    expect(resposta.body.erro).toContain('Formatura');
  });

  it('recusa evento por cima de reserva existente e diz qual e', async () => {
    expect((await pedirReserva(quadra, '10:00', '11:00')).status).toBe(201);
    const resposta = await criarEvento({ nome: 'Evento', data_inicio: DIA, dia_todo: true, quadra_ids: [quadra.id] });
    expect(resposta.status).toBe(409);
    expect(resposta.body.erro).toContain('Maria da Silva');
    // em outro horario do mesmo dia pode
    expect((await criarEvento({ nome: 'Evento', data_inicio: DIA, hora_inicio: '14:00', hora_fim: '16:00', quadra_ids: [quadra.id] })).status).toBe(201);
  });

  it('estadio: entra no evento e nao pode ter dois eventos ao mesmo tempo', async () => {
    const primeiro = await criarEvento({ nome: 'Final do campeonato', data_inicio: DIA, dia_todo: true, estadio: true });
    expect(primeiro.status).toBe(201);
    expect(primeiro.body.estadio).toBe(true);
    expect(primeiro.body.quadras).toEqual([]);

    const segundo = await criarEvento({ nome: 'Outro jogo', data_inicio: DIA, hora_inicio: '10:00', hora_fim: '12:00', estadio: true });
    expect(segundo.status).toBe(409);
    expect(segundo.body.erro).toContain('estádio');
  });

  it('remover o evento libera os horarios', async () => {
    const { body } = await criarEvento({ nome: 'Show', data_inicio: DIA, dia_todo: true, quadra_ids: [quadra.id] });
    const remocao = await request(app).delete(`/api/eventos/${body.id}`).set('Authorization', `Bearer ${token}`);
    expect(remocao.status).toBe(204);
    expect((await disponibilidade(quadra)).body.aberto).toBe(true);
    const lista = await request(app).get('/api/eventos').set('Authorization', `Bearer ${token}`);
    expect(lista.body).toEqual([]);
  });

  it('valida os dados e exige admin', async () => {
    expect((await criarEvento({ nome: 'Sem local', data_inicio: DIA, dia_todo: true })).status).toBe(400);
    expect((await criarEvento({ nome: 'Horario invertido', data_inicio: DIA, hora_inicio: '12:00', hora_fim: '10:00', quadra_ids: [quadra.id] })).status).toBe(400);
    expect((await criarEvento({ nome: 'Passado', data_inicio: '2020-01-01', dia_todo: true, quadra_ids: [quadra.id] })).status).toBe(400);

    const funcionario = gerarTokenTeste(await criarUsuario({ role: 'funcionario' }));
    const negado = await request(app).post('/api/eventos').set('Authorization', `Bearer ${funcionario}`).send({ nome: 'X', data_inicio: DIA });
    expect(negado.status).toBe(403);
    expect((await request(app).get('/api/eventos')).status).toBe(401);
  });
});
