// Testes de despesas operacionais (agua, luz, funcionarios) e do resumo financeiro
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

describe('POST /api/despesas', () => {
  it('admin lanca uma despesa operacional', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      // categoria "outro" nao exige comprovante (agua/luz exigem, ver describe proprio mais abaixo)
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'outro', descricao: 'Material de limpeza', valor: 450.5, data: '2026-08-10' });

    expect(resposta.status).toBe(201);
    expect(resposta.body.categoria).toBe('outro');
  });

  it('funcionario (nao admin) nao pode lancar despesa', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const token = gerarTokenTeste(funcionario);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .send({ categoria: 'agua', valor: 100, data: '2026-08-10' });

    expect(resposta.status).toBe(403); // 403 = logado, mas sem permissao de admin
  });

  it('visitante sem login nao pode lancar despesa', async () => {
    const resposta = await request(app).post('/api/despesas').send({ categoria: 'agua', valor: 100, data: '2026-08-10' });
    expect(resposta.status).toBe(401);
  });

  it('admin anexa o comprovante (PDF/foto) da conta ao lancar a despesa', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .field('categoria', 'agua')
      .field('valor', '120.90')
      .field('data', '2026-08-10')
      .attach('comprovante', Buffer.from('%PDF-1.4 conteudo de teste'), {
        filename: 'conta-agua.pdf',
        contentType: 'application/pdf',
      });

    expect(resposta.status).toBe(201);
    expect(resposta.body.comprovante_url).toMatch(/^\/uploads\/despesas\/.+\.pdf$/);
  });

  it('rejeita anexo que nao e PDF nem imagem', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const token = gerarTokenTeste(admin);

    const resposta = await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${token}`)
      .field('categoria', 'agua')
      .field('valor', '50')
      .field('data', '2026-08-10')
      .attach('comprovante', Buffer.from('conteudo qualquer'), {
        filename: 'arquivo.txt',
        contentType: 'text/plain',
      });

    expect(resposta.status).toBe(400);
  });
});

describe('GET /api/relatorios/completo', () => {
  it('calcula faturamento, gastos e lucro do periodo e traz so os relatorios escolhidos', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra({ valor_hora: 100 });
    const tokenAdmin = gerarTokenTeste(admin);

    // Uma reserva confirmada de 1h = R$100 de faturamento (lancada pela equipe ja nasce confirmada)
    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ quadra_id: quadra.id, nome: 'Carlos Souza', telefone: '51988887777', data: '2099-06-10', hora_inicio: '10:00', hora_fim: '11:00' });

    // Uma manutencao de R$30
    await db('manutencoes').insert({
      quadra_id: quadra.id,
      data_inicio: '2099-06-05',
      data_fim: '2099-06-05',
      tipo: 'preventiva',
      valor_gasto: 30,
    });

    // Uma despesa operacional de R$20 (categoria "outro" nao exige comprovante)
    await request(app)
      .post('/api/despesas')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ categoria: 'outro', valor: 20, data: '2099-06-01' });

    const resposta = await request(app)
      .get('/api/relatorios/completo')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .query({ data_inicio: '2099-06-01', data_fim: '2099-06-30', tipos: 'resumo,outras' });

    expect(resposta.status).toBe(200);
    expect(Object.keys(resposta.body.relatorios)).toEqual(['resumo', 'outras']);
    const resumo = resposta.body.relatorios.resumo;
    expect(resumo.faturamento).toBe(100);
    expect(resumo.gasto_manutencao).toBe(30);
    expect(resumo.gasto_outros).toBe(20);
    expect(resumo.lucro).toBe(50); // 100 - 30 - 20
    expect(resposta.body.relatorios.outras).toEqual([{ data: '2099-06-01', descricao: '-', valor: 20, comprovante: false }]);
  });

  it('sem tipos informados traz todos os relatorios', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const resposta = await request(app)
      .get('/api/relatorios/completo')
      .set('Authorization', `Bearer ${gerarTokenTeste(admin)}`)
      .query({ data_inicio: '2099-06-01', data_fim: '2099-06-30' });

    expect(resposta.status).toBe(200);
    expect(Object.keys(resposta.body.relatorios)).toEqual([
      'resumo', 'faturamento', 'ocupacao', 'mensalistas', 'reservas', 'agua', 'luz', 'profissionais', 'outras', 'manutencoes',
    ]);
  });

  it('funcionario nao acessa relatorios', async () => {
    const funcionario = await criarUsuario({ role: 'funcionario' });
    const resposta = await request(app)
      .get('/api/relatorios/completo')
      .set('Authorization', `Bearer ${gerarTokenTeste(funcionario)}`)
      .query({ data_inicio: '2099-06-01', data_fim: '2099-06-30' });

    expect(resposta.status).toBe(403);
  });
});
