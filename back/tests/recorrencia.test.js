// Testes das regras de negocio das reservas recorrentes (horario fixo semanal, ex: toda quarta as 10h)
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

// 2099-06-10, 2099-06-17 e 2099-06-24 caem todas numa quarta-feira (dia_semana = 3),
// datas fixas no futuro para os testes nao virarem "passado" com o tempo
const DIA_SEMANA_QUARTA = 3;
const OCORRENCIA_1 = '2099-06-10';
const OCORRENCIA_2 = '2099-06-17';
const OCORRENCIA_3 = '2099-06-24';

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

describe('POST /api/recorrencias', () => {
  it('cria a recorrencia e ja gera as ocorrencias futuras na agenda', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra({ valor_hora: 100 });
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${token}`)
      .send({
        quadra_id: quadra.id,
        dia_semana: DIA_SEMANA_QUARTA,
        hora_inicio: '10:00',
        hora_fim: '11:00',
        data_inicio: OCORRENCIA_1,
        data_fim: OCORRENCIA_3,
      });

    expect(resposta.status).toBe(201);
    expect(resposta.body.ocorrencias_criadas).toHaveLength(3); // 10, 17 e 24 de junho
    expect(resposta.body.ocorrencias_criadas.map((r) => r.data).sort()).toEqual(
      [OCORRENCIA_1, OCORRENCIA_2, OCORRENCIA_3].sort()
    );
    expect(resposta.body.ocorrencias_criadas.every((r) => r.recorrencia_id === resposta.body.recorrencia.id)).toBe(true);
  });

  it('pula (sem travar a serie) a ocorrencia que cai num horario ja reservado por outra pessoa', async () => {
    const dono = await criarUsuario({ role: 'cliente', email: 'dono@teste.com' });
    const outroCliente = await criarUsuario({ role: 'cliente', email: 'outro@teste.com' });
    const quadra = await criarQuadra();
    const tokenOutro = gerarTokenTeste(outroCliente);
    const tokenDono = gerarTokenTeste(dono);

    // Alguem ja reservou justamente a segunda ocorrencia (17/06) antes da recorrencia ser criada
    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenOutro}`)
      .send({ quadra_id: quadra.id, data: OCORRENCIA_2, hora_inicio: '10:00', hora_fim: '11:00' });

    const resposta = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${tokenDono}`)
      .send({
        quadra_id: quadra.id,
        dia_semana: DIA_SEMANA_QUARTA,
        hora_inicio: '10:00',
        hora_fim: '11:00',
        data_inicio: OCORRENCIA_1,
        data_fim: OCORRENCIA_3,
      });

    expect(resposta.status).toBe(201);
    expect(resposta.body.ocorrencias_criadas).toHaveLength(2); // 10 e 24, a 17 ficou pulada
    expect(resposta.body.ocorrencias_puladas).toHaveLength(1);
    expect(resposta.body.ocorrencias_puladas[0].data).toBe(OCORRENCIA_2);
  });

  it('rejeita dia_semana fora do intervalo 0-6', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, dia_semana: 7, hora_inicio: '10:00', hora_fim: '11:00', data_inicio: OCORRENCIA_1 });

    expect(resposta.status).toBe(400);
  });

  it('cliente comum nao consegue criar recorrencia em nome de outro usuario', async () => {
    const cliente = await criarUsuario({ role: 'cliente', email: 'cliente@teste.com' });
    const outroUsuario = await criarUsuario({ role: 'cliente', email: 'vitima@teste.com' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${token}`)
      .send({
        quadra_id: quadra.id,
        dia_semana: DIA_SEMANA_QUARTA,
        hora_inicio: '10:00',
        hora_fim: '11:00',
        data_inicio: OCORRENCIA_1,
        usuario_id: outroUsuario.id, // tentativa de impersonar outro usuario
      });

    expect(resposta.status).toBe(201);
    expect(resposta.body.recorrencia.usuario_id).toBe(cliente.id); // ignora o usuario_id enviado, usa quem esta logado
  });
});

describe('GET /api/recorrencias', () => {
  it('cliente ve so as proprias recorrencias; admin ve todas', async () => {
    const clienteA = await criarUsuario({ role: 'cliente', email: 'a@teste.com' });
    const clienteB = await criarUsuario({ role: 'cliente', email: 'b@teste.com' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenA = gerarTokenTeste(clienteA);
    const tokenB = gerarTokenTeste(clienteB);
    const tokenAdmin = gerarTokenTeste(admin);

    await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ quadra_id: quadra.id, dia_semana: DIA_SEMANA_QUARTA, hora_inicio: '08:00', hora_fim: '09:00', data_inicio: OCORRENCIA_1 });
    await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ quadra_id: quadra.id, dia_semana: DIA_SEMANA_QUARTA, hora_inicio: '09:00', hora_fim: '10:00', data_inicio: OCORRENCIA_1 });

    const respostaA = await request(app).get('/api/recorrencias').set('Authorization', `Bearer ${tokenA}`);
    expect(respostaA.body).toHaveLength(1);
    expect(respostaA.body[0].usuario_id).toBe(clienteA.id);

    const respostaAdmin = await request(app).get('/api/recorrencias').set('Authorization', `Bearer ${tokenAdmin}`);
    expect(respostaAdmin.body).toHaveLength(2); // admin ve as duas
  });
});

describe('PATCH /api/recorrencias/:id/cancelar', () => {
  it('permite que o dono cancele a propria recorrencia', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const criada = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, dia_semana: DIA_SEMANA_QUARTA, hora_inicio: '10:00', hora_fim: '11:00', data_inicio: OCORRENCIA_1 });

    const resposta = await request(app)
      .patch(`/api/recorrencias/${criada.body.recorrencia.id}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.ativa).toBeFalsy(); // sqlite guarda booleano como 0/1
  });

  it('impede que um cliente cancele a recorrencia de outro cliente (regra de negocio 7)', async () => {
    const dono = await criarUsuario({ role: 'cliente', email: 'dono@teste.com' });
    const outroCliente = await criarUsuario({ role: 'cliente', email: 'outro@teste.com' });
    const quadra = await criarQuadra();
    const tokenDono = gerarTokenTeste(dono);
    const tokenOutro = gerarTokenTeste(outroCliente);

    const criada = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${tokenDono}`)
      .send({ quadra_id: quadra.id, dia_semana: DIA_SEMANA_QUARTA, hora_inicio: '10:00', hora_fim: '11:00', data_inicio: OCORRENCIA_1 });

    const resposta = await request(app)
      .patch(`/api/recorrencias/${criada.body.recorrencia.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenOutro}`); // outro cliente tentando cancelar

    expect(resposta.status).toBe(403);

    // a recorrencia continua ativa, nao foi cancelada de fato
    const recorrenciaNoBanco = await db('reservas_recorrentes').where({ id: criada.body.recorrencia.id }).first();
    expect(recorrenciaNoBanco.ativa).toBeTruthy();
  });

  it('permite que o admin cancele a recorrencia de qualquer cliente', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    const criada = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, dia_semana: DIA_SEMANA_QUARTA, hora_inicio: '10:00', hora_fim: '11:00', data_inicio: OCORRENCIA_1 });

    const resposta = await request(app)
      .patch(`/api/recorrencias/${criada.body.recorrencia.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenAdmin}`);

    expect(resposta.status).toBe(200);
  });

  it('cancela so as ocorrencias futuras da serie, preservando o historico de ocorrencias passadas (regra de negocio 6)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const criada = await request(app)
      .post('/api/recorrencias')
      .set('Authorization', `Bearer ${token}`)
      .send({
        quadra_id: quadra.id,
        dia_semana: DIA_SEMANA_QUARTA,
        hora_inicio: '10:00',
        hora_fim: '11:00',
        data_inicio: OCORRENCIA_1,
        data_fim: OCORRENCIA_3,
      });
    const recorrenciaId = criada.body.recorrencia.id;

    // Insere direto no banco uma ocorrencia "passada" dessa mesma serie (o fluxo normal nao permite
    // criar reserva no passado, entao simulamos uma ocorrencia de uma semana que ja aconteceu)
    const [idPassada] = await db('reservas').insert({
      quadra_id: quadra.id,
      usuario_id: cliente.id,
      recorrencia_id: recorrenciaId,
      data: '2020-01-01',
      hora_inicio: '10:00',
      hora_fim: '11:00',
      status: 'confirmada',
      status_pagamento: 'pago',
      valor_cobrado: 100,
    });

    const resposta = await request(app)
      .patch(`/api/recorrencias/${recorrenciaId}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(200);

    const ocorrenciasFuturas = await db('reservas').where({ recorrencia_id: recorrenciaId }).andWhere('data', '>=', OCORRENCIA_1);
    expect(ocorrenciasFuturas.every((r) => r.status === 'cancelada')).toBe(true); // todas as futuras foram canceladas

    const ocorrenciaPassada = await db('reservas').where({ id: idPassada }).first();
    expect(ocorrenciaPassada.status).toBe('confirmada'); // a ocorrencia passada nao foi mexida
  });
});
