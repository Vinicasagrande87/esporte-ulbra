// Testes do login (so equipe) e do gerenciamento da equipe pelo admin
const request = require('supertest');
const app = require('../src/app');
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarUsuario, gerarTokenTeste } = require('./setup');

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

describe('POST /api/auth/login', () => {
  it('autentica admin e funcionario com email e senha corretos', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    await criarUsuario({ role: 'funcionario', email: 'recepcao@teste.com', senha: 'segredo123' });

    const admin = await request(app).post('/api/auth/login').send({ email: 'chefe@teste.com', senha: 'segredo123' });
    expect(admin.status).toBe(200);
    expect(admin.body.usuario.role).toBe('admin');
    expect(admin.body.token).toBeDefined();

    // email com maiusculas/espacos tambem entra
    const funcionario = await request(app).post('/api/auth/login').send({ email: ' Recepcao@Teste.com ', senha: 'segredo123' });
    expect(funcionario.status).toBe(200);
    expect(funcionario.body.usuario.role).toBe('funcionario');
  });

  it('rejeita senha incorreta, usuario desativado e conta de cliente antiga', async () => {
    await criarUsuario({ role: 'admin', email: 'chefe@teste.com', senha: 'segredo123' });
    await criarUsuario({ role: 'funcionario', email: 'saiu@teste.com', senha: 'segredo123', ativo: false });
    await criarUsuario({ role: 'cliente', email: 'cliente@teste.com', senha: 'segredo123' });

    for (const [email, senha] of [
      ['chefe@teste.com', 'errada'],
      ['saiu@teste.com', 'segredo123'],
      ['cliente@teste.com', 'segredo123'],
    ]) {
      const resposta = await request(app).post('/api/auth/login').send({ email, senha });
      expect(resposta.status).toBe(401);
    }
  });

  it('cadastro publico nao existe mais', async () => {
    const resposta = await request(app)
      .post('/api/auth/registrar')
      .send({ nome: 'X', email: 'x@teste.com', senha: '123456', telefone: '51999999999' });
    expect(resposta.status).toBe(404);
  });

  it('desativar um funcionario corta o acesso na hora, mesmo com token valido', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const token = gerarTokenTeste(funcionario);

    expect((await request(app).get('/api/painel').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    await db('usuarios').where({ id: funcionario.id }).update({ ativo: false });
    expect((await request(app).get('/api/painel').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
});

describe('Equipe (/api/usuarios)', () => {
  it('admin cria login de funcionario, que entra e so mexe em reservas', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const tokenAdmin = gerarTokenTeste(admin);

    const criado = await request(app)
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nome: 'Ana Recepcao', email: 'Ana@Teste.com', senha: 'senhaforte', role: 'funcionario' });
    expect(criado.status).toBe(201);
    expect(criado.body.email).toBe('ana@teste.com');
    expect(criado.body.senha_hash).toBeUndefined();

    const login = await request(app).post('/api/auth/login').send({ email: 'ana@teste.com', senha: 'senhaforte' });
    const tokenFuncionario = login.body.token;

    // reservas: liberado
    expect((await request(app).get('/api/reservas').set('Authorization', `Bearer ${tokenFuncionario}`)).status).toBe(200);
    expect((await request(app).get('/api/mensalistas').set('Authorization', `Bearer ${tokenFuncionario}`)).status).toBe(200);
    // painel sem os numeros financeiros
    const painel = await request(app).get('/api/painel').set('Authorization', `Bearer ${tokenFuncionario}`);
    expect(painel.status).toBe(200);
    expect(painel.body.mes).toBeUndefined();
    // financeiro, precos, horarios, equipe: bloqueado
    for (const rota of ['/api/despesas', '/api/precos', '/api/horarios', '/api/usuarios', '/api/historico']) {
      expect((await request(app).get(rota).set('Authorization', `Bearer ${tokenFuncionario}`)).status).toBe(403);
    }
  });

  it('nao deixa o sistema ficar sem administrador ativo', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const outroAdmin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    // nao pode desativar a si mesmo
    const proprio = await request(app).patch(`/api/usuarios/${admin.id}`).set('Authorization', `Bearer ${token}`).send({ ativo: false });
    expect(proprio.status).toBe(400);

    // pode desativar o outro admin enquanto sobrar um
    const outro = await request(app).patch(`/api/usuarios/${outroAdmin.id}`).set('Authorization', `Bearer ${token}`).send({ ativo: false });
    expect(outro.status).toBe(200);
    expect(outro.body.ativo).toBeFalsy();
  });

  it('registra no historico quem criou o login', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    await request(app)
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${gerarTokenTeste(admin)}`)
      .send({ nome: 'Bruno Caixa', email: 'bruno@teste.com', senha: 'senhaforte' });

    const historico = await request(app).get('/api/historico').set('Authorization', `Bearer ${gerarTokenTeste(admin)}`);
    expect(historico.body[0].usuario_nome).toBe('Admin Teste');
    expect(historico.body[0].descricao).toContain('Bruno Caixa');
  });
});
