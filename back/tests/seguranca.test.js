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

// ip: simula o endereco do cliente pelo cabecalho x-forwarded-for (o mesmo que a Vercel preenche)
const login = (email, senha, ip = '10.0.0.1') =>
  request(app).post('/api/auth/login').set('x-forwarded-for', ip).send({ email, senha });
const contador = async (chave) => Number((await db('tentativas_acesso').where({ chave }).count({ n: '*' }).first()).n);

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

  it('com o email travado no IP A, o dono entra normalmente pelo IP B', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let i = 0; i < 5; i++) {
      expect((await login('chefe@teste.com', 'errada', '200.0.0.1')).status).toBe(401);
    }
    const noIpA = await login('chefe@teste.com', 'segredo123', '200.0.0.1');
    expect(noIpA.status).toBe(429);
    expect(noIpA.headers['retry-after']).toBe('900');

    expect((await login('chefe@teste.com', 'segredo123', '200.0.0.2')).status).toBe(200);
  });

  it('a trava por IP (20 erros, mesmo com emails diferentes) continua valendo', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let i = 0; i < 20; i++) {
      expect((await login(`teste${i}@x.com`, 'errada', '200.0.0.9')).status).toBe(401);
    }
    expect((await login('chefe@teste.com', 'segredo123', '200.0.0.9')).status).toBe(429);
    expect((await login('chefe@teste.com', 'segredo123', '200.0.0.10')).status).toBe(200);
  });

  it('a trava geral do email (50 erros de qualquer IP) segura ataque espalhado em muitos IPs', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let ip = 1; ip <= 10; ip++) {
      for (let i = 0; i < 5; i++) await login('chefe@teste.com', 'errada', `150.0.0.${ip}`);
    }
    expect((await login('chefe@teste.com', 'segredo123', '150.0.0.99')).status).toBe(429);
  });

  it('o login certo limpa so o contador daquele email + IP', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    for (let i = 0; i < 3; i++) await login('chefe@teste.com', 'errada', '200.0.0.5');
    await login('outro@teste.com', 'errada', '200.0.0.5');
    await login('chefe@teste.com', 'errada', '200.0.0.6');

    expect((await login('chefe@teste.com', 'segredo123', '200.0.0.5')).status).toBe(200);

    expect(await contador('login:chefe@teste.com:200.0.0.5')).toBe(0); // limpo
    expect(await contador('login:chefe@teste.com:200.0.0.6')).toBe(1); // outro IP: mantido
    expect(await contador('login-ip:200.0.0.5')).toBe(4); // trava por IP: mantida
    expect(await contador('login-email:chefe@teste.com')).toBe(4); // trava geral do email: mantida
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
