// Testes de funcionarios (custo fixo mensal) e da geracao automatica da despesa do mes
const request = require('supertest');
const app = require('../src/app');
const { db, prepararBanco, limparBanco, criarEstabelecimento, criarUsuario, gerarTokenTeste } = require('./setup');

beforeAll(async () => {
  await prepararBanco();
});

beforeEach(async () => {
  await limparBanco();
  await criarEstabelecimento();
  await db('funcionarios').del(); // limparBanco (setup.js) nao conhece essa tabela nova, limpa aqui
});

afterAll(async () => {
  await db.destroy();
});

describe('POST /api/funcionarios', () => {
  it('admin cadastra um funcionario', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Carlos Zelador', salario: 1800 });

    expect(resposta.status).toBe(201);
    expect(resposta.body.nome).toBe('Carlos Zelador');
    expect(resposta.body.ativo).toBeTruthy();
  });

  it('cliente comum nao pode cadastrar funcionario', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Carlos Zelador', salario: 1800 });

    expect(resposta.status).toBe(403);
  });

  it('rejeita cadastro sem nome ou salario', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Carlos Zelador' });

    expect(resposta.status).toBe(400);
  });
});

describe('PUT /api/funcionarios/:id e DELETE (desativar)', () => {
  it('admin edita o salario de um funcionario', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const criado = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Ana Recepcao', salario: 1500 });

    const resposta = await request(app)
      .put(`/api/funcionarios/${criado.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ salario: 1650 });

    expect(resposta.status).toBe(200);
    expect(Number(resposta.body.salario)).toBe(1650);
  });

  it('admin desativa um funcionario (nao apaga, so para de gerar despesa nova)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const criado = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Ana Recepcao', salario: 1500 });

    const resposta = await request(app).delete(`/api/funcionarios/${criado.body.id}`).set('Authorization', `Bearer ${token}`);
    expect(resposta.status).toBe(204);

    const noBanco = await db('funcionarios').where({ id: criado.body.id }).first();
    expect(noBanco).toBeDefined(); // continua existindo
    expect(noBanco.ativo).toBeFalsy();
  });
});

describe('Geracao automatica da despesa mensal de funcionarios', () => {
  it('gera a despesa do mes ao listar despesas, sem precisar lancar na mao', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Carlos Zelador', salario: 1800 });

    const resposta = await request(app).get('/api/despesas').set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    const gerada = resposta.body.find((d) => d.categoria === 'funcionarios' && d.descricao === 'Carlos Zelador');
    expect(gerada).toBeDefined();
    expect(Number(gerada.valor)).toBe(1800);
  });

  it('nao duplica a despesa do mes ao listar mais de uma vez (idempotente)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Carlos Zelador', salario: 1800 });

    await request(app).get('/api/despesas').set('Authorization', `Bearer ${token}`);
    await request(app).get('/api/despesas').set('Authorization', `Bearer ${token}`);
    const resposta = await request(app).get('/api/despesas').set('Authorization', `Bearer ${token}`);

    const geradas = resposta.body.filter((d) => d.categoria === 'funcionarios' && d.descricao === 'Carlos Zelador');
    expect(geradas).toHaveLength(1); // uma unica despesa no mes, mesmo listando 3 vezes
  });

  it('funcionario inativo nao gera despesa nova', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const criado = await request(app)
      .post('/api/funcionarios')
      .set('Authorization', `Bearer ${token}`)
      .send({ nome: 'Ex Funcionario', salario: 1500 });
    await request(app).delete(`/api/funcionarios/${criado.body.id}`).set('Authorization', `Bearer ${token}`);

    const resposta = await request(app).get('/api/despesas').set('Authorization', `Bearer ${token}`);

    const gerada = resposta.body.find((d) => d.descricao === 'Ex Funcionario');
    expect(gerada).toBeUndefined();
  });
});

describe('Comprovante obrigatorio para agua/luz', () => {
  it('rejeita despesa de agua sem anexar comprovante', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'agua', valor: 100, data: '2026-08-10' });

    expect(resposta.status).toBe(400);
  });

  it('rejeita despesa de luz sem anexar comprovante', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'luz', valor: 100, data: '2026-08-10' });

    expect(resposta.status).toBe(400);
  });

  it('aceita despesa "outro" sem comprovante (nao e obrigatorio pra essa categoria)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'outro', valor: 100, data: '2026-08-10' });

    expect(resposta.status).toBe(201);
  });
});
