// Testes das protecoes de seguranca: trava de login, limite dos pedidos do site, comprovantes
// so para o admin, cabecalhos de seguranca e token com algoritmo errado
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarUsuario, criarQuadra, gerarTokenTeste } = require('./setup');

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

const login = (email, senha) => request(app).post('/api/auth/login').send({ email, senha });

describe('Trava contra chute de senha', () => {
  it('depois de 5 senhas erradas o login fica travado, ate com a senha certa', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let i = 0; i < 5; i++) {
      expect((await login('chefe@teste.com', 'errada')).status).toBe(401);
    }
    const travado = await login('chefe@teste.com', 'segredo123');
    expect(travado.status).toBe(429);
    expect(travado.body.erro).toMatch(/Muitas tentativas/);
  });

  it('acertar a senha zera os erros anteriores', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let i = 0; i < 4; i++) await login('chefe@teste.com', 'errada');
    expect((await login('chefe@teste.com', 'segredo123')).status).toBe(200);
    for (let i = 0; i < 4; i++) await login('chefe@teste.com', 'errada');
    expect((await login('chefe@teste.com', 'segredo123')).status).toBe(200);
  });

  it('recusa email/senha que nao sao texto (sem erro 500)', async () => {
    const resposta = await request(app).post('/api/auth/login').send({ email: { $ne: '' }, senha: ['x'] });
    expect(resposta.status).toBe(400);
  });
});

describe('Limite das rotas publicas', () => {
  it('o mesmo IP faz no maximo 10 pedidos de reserva por hora', async () => {
    const quadra = await criarQuadra();
    const respostas = [];
    for (let i = 0; i < 11; i++) {
      // pedidos invalidos de proposito (sem horario): contam para o limite mesmo assim
      respostas.push((await request(app).post('/api/reservas/publica').send({ quadra_id: quadra.id })).status);
    }
    expect(respostas.slice(0, 10).every((s) => s === 400)).toBe(true);
    expect(respostas[10]).toBe(429);
  });
});

describe('Comprovantes de despesa', () => {
  it('visitante e funcionario nao abrem comprovantes; admin sim (404 = arquivo inexistente)', async () => {
    const admin = await criarUsuario({ role: 'admin', email: 'chefe@teste.com' });
    const funcionario = await criarUsuario({ role: 'funcionario', email: 'recepcao@teste.com' });
    const caminho = '/uploads/despesas/qualquer.pdf';

    expect((await request(app).get(caminho)).status).toBe(401);
    expect((await request(app).get(caminho).set('Authorization', `Bearer ${gerarTokenTeste(funcionario)}`)).status).toBe(403);
    expect((await request(app).get(caminho).set('Authorization', `Bearer ${gerarTokenTeste(admin)}`)).status).toBe(404);
  });
});

describe('Cabecalhos e tokens', () => {
  it('manda cabecalhos de seguranca e nao revela que roda Express', async () => {
    const resposta = await request(app).get('/health');
    expect(resposta.headers['x-powered-by']).toBeUndefined();
    expect(resposta.headers['x-content-type-options']).toBe('nosniff');
    expect(resposta.headers['strict-transport-security']).toBeDefined();
    expect(resposta.headers['x-frame-options']).toBeDefined();
  });

  it('recusa token sem assinatura (alg none) e token assinado com outro segredo', async () => {
    const admin = await criarUsuario({ role: 'admin', email: 'chefe@teste.com' });
    const semAssinatura = jwt.sign({ id: admin.id, role: 'admin' }, null, { algorithm: 'none' });
    const outroSegredo = jwt.sign({ id: admin.id, role: 'admin' }, 'segredo-de-atacante');
    expect((await request(app).get('/api/auth/eu').set('Authorization', `Bearer ${semAssinatura}`)).status).toBe(401);
    expect((await request(app).get('/api/auth/eu').set('Authorization', `Bearer ${outroSegredo}`)).status).toBe(401);
  });
});
