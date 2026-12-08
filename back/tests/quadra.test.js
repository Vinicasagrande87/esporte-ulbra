// Testes da vitrine publica: quadras e disponibilidade devem ser visiveis sem login
const request = require('supertest'); // simula requisicoes HTTP contra o app
const app = require('../src/app'); // aplicacao Express configurada
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarQuadra, criarUsuario, gerarTokenTeste } = require('./setup'); // helpers de teste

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

describe('Vitrine publica de quadras (sem login)', () => {
  it('GET /api/quadras lista as quadras sem exigir token', async () => {
    await criarQuadra({ valor_hora: 120 });

    const resposta = await request(app).get('/api/quadras'); // sem Authorization

    expect(resposta.status).toBe(200);
    expect(resposta.body.length).toBe(1);
    expect(resposta.body[0].valor_hora).toBe(120);
  });

  it('GET /api/quadras/:id mostra o detalhe da quadra sem exigir token', async () => {
    const quadra = await criarQuadra();

    const resposta = await request(app).get(`/api/quadras/${quadra.id}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.id).toBe(quadra.id);
  });

  it('GET /api/reservas/disponibilidade mostra os horarios sem exigir token', async () => {
    const quadra = await criarQuadra();

    const resposta = await request(app)
      .get('/api/reservas/disponibilidade')
      .query({ quadra_id: quadra.id, data: '2099-06-10' });

    expect(resposta.status).toBe(200);
    expect(resposta.body.ocupados).toEqual([]);
    expect(resposta.body.emManutencao).toBe(false);
  });

  it('POST /api/quadras continua bloqueado sem token (criar quadra exige admin)', async () => {
    const resposta = await request(app).post('/api/quadras').send({ nome: 'X', tipo_esporte: 'volei', valor_hora: 10 });

    expect(resposta.status).toBe(401);
  });
});

describe('Gerenciamento de quadras restrito ao admin', () => {
  it('cliente logado (nao admin) nao pode criar quadra', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/quadras')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Quadra Pirata', tipo_esporte: 'volei', valor_hora: 10 });

    expect(resposta.status).toBe(403);
  });

  it('cliente logado (nao admin) nao pode desativar quadra', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app).delete(`/api/quadras/${quadra.id}`).set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(403);
    const quadraNoBanco = await db('quadras').where({ id: quadra.id }).first();
    expect(quadraNoBanco.ativa).toBeTruthy(); // continua ativa, nada mudou
  });

  it('admin desativa uma quadra e ela deixa de aceitar novas reservas (regra de negocio 1)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const tokenAdmin = gerarTokenTeste(admin);
    const tokenCliente = gerarTokenTeste(cliente);

    const desativacao = await request(app).delete(`/api/quadras/${quadra.id}`).set('Authorization', `Bearer ${tokenAdmin}`);
    expect(desativacao.status).toBe(204);

    // a quadra desativada ainda continua visivel na vitrine (historico), so nao aceita nova reserva
    const detalhe = await request(app).get(`/api/quadras/${quadra.id}`);
    expect(detalhe.body.ativa).toBeFalsy();

    const tentativaReserva = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: '2099-06-10', hora_inicio: '10:00', hora_fim: '11:00' });

    expect(tentativaReserva.status).toBe(400);
  });
});
