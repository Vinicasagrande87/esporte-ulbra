// Testes do fluxo de autenticacao: cadastro e login
const request = require('supertest'); // simula requisicoes HTTP contra o app, sem subir servidor real
const app = require('../src/app'); // aplicacao Express configurada
const { db, prepararBanco, limparBanco, criarEstabelecimento } = require('./setup'); // helpers de teste

// Antes de todos os testes deste arquivo, garante que as tabelas existem
beforeAll(async () => {
  await prepararBanco();
});

// Antes de cada teste, comeca com o banco limpo e um estabelecimento base criado
beforeEach(async () => {
  await limparBanco();
  await criarEstabelecimento();
});

// Depois de todos os testes, fecha a conexao com o banco (evita processo pendurado no Jest)
afterAll(async () => {
  await db.destroy();
});

describe('POST /api/auth/registrar', () => {
  it('cria um novo usuario cliente e devolve um token', async () => {
    const resposta = await request(app).post('/api/auth/registrar').send({
      nome: 'Joao da Silva',
      email: 'joao@teste.com',
      senha: 'minhasenha',
      telefone: '51999990000',
    });

    expect(resposta.status).toBe(201); // 201 = criado com sucesso
    expect(resposta.body.token).toBeDefined(); // token deve vir na resposta
    expect(resposta.body.usuario.role).toBe('cliente'); // cadastro publico sempre cria cliente
  });

  it('nao permite cadastrar dois usuarios com o mesmo email', async () => {
    await request(app).post('/api/auth/registrar').send({
      nome: 'Joao da Silva',
      email: 'duplicado@teste.com',
      senha: 'minhasenha',
      telefone: '51999990000',
    });

    const segundaTentativa = await request(app).post('/api/auth/registrar').send({
      nome: 'Outro Joao',
      email: 'duplicado@teste.com', // mesmo email do cadastro anterior
      senha: 'outrasenha',
      telefone: '51999990000',
    });

    expect(segundaTentativa.status).toBe(409); // 409 = conflito, email ja usado
  });

  it('exige telefone no cadastro (e por ele que o admin combina o sinal)', async () => {
    const resposta = await request(app).post('/api/auth/registrar').send({
      nome: 'Sem Telefone',
      email: 'semtelefone@teste.com',
      senha: 'minhasenha',
    });

    expect(resposta.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('autentica um usuario com email e senha corretos', async () => {
    await request(app).post('/api/auth/registrar').send({
      nome: 'Maria',
      email: 'maria@teste.com',
      senha: 'senhacerta',
      telefone: '51999990000',
    });

    const resposta = await request(app).post('/api/auth/login').send({
      email: 'maria@teste.com',
      senha: 'senhacerta',
    });

    expect(resposta.status).toBe(200); // login valido
    expect(resposta.body.token).toBeDefined();
  });

  it('rejeita login com senha incorreta', async () => {
    await request(app).post('/api/auth/registrar').send({
      nome: 'Maria',
      email: 'maria2@teste.com',
      senha: 'senhacerta',
      telefone: '51999990000',
    });

    const resposta = await request(app).post('/api/auth/login').send({
      email: 'maria2@teste.com',
      senha: 'senhaerrada',
    });

    expect(resposta.status).toBe(401); // 401 = nao autorizado
  });
});
