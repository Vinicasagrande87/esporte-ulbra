// Testes da vitrine publica: quadras e disponibilidade devem ser visiveis sem login
const request = require('supertest'); // simula requisicoes HTTP contra o app
const app = require('../src/app'); // aplicacao Express configurada
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarQuadra } = require('./setup'); // helpers de teste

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
