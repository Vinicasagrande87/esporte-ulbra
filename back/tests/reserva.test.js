// Testes das regras de negocio da agenda (conflito de horario, manutencao, permissao de cancelamento)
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

// Data fixa no futuro para as reservas de teste nao virarem "passado" com o tempo
const DATA_FUTURA = '2099-06-10';

beforeAll(async () => {
  await prepararBanco(); // aplica as migrations no banco de teste
});

beforeEach(async () => {
  await limparBanco(); // comeca cada teste com o banco zerado
  await criarEstabelecimento(); // recria o estabelecimento base
});

afterAll(async () => {
  await db.destroy(); // fecha a conexao com o banco ao final dos testes
});

describe('POST /api/reservas', () => {
  it('cria uma reserva avulsa com sucesso', async () => {
    const cliente = await criarUsuario({ role: 'cliente' }); // usuario que vai reservar
    const quadra = await criarQuadra({ valor_hora: 100 }); // quadra de teste com valor_hora = 100
    const token = gerarTokenTeste(cliente); // token de autenticacao do cliente

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(201); // 201 = reserva criada
    expect(resposta.body.valor_cobrado).toBe(100); // 1 hora inteira ao valor_hora da quadra
  });

  it('permite reservar sem login, informando nome/telefone/email/endereco (regra de negocio 8)', async () => {
    const quadra = await criarQuadra({ valor_hora: 100 });

    const resposta = await request(app)
      .post('/api/reservas') // sem Authorization: reserva como visitante
      .send({
        quadra_id: quadra.id,
        data: DATA_FUTURA,
        hora_inicio: '10:00',
        hora_fim: '11:00',
        nome: 'Maria Visitante',
        telefone: '51999990000',
        email: 'maria@teste.com',
        endereco: 'Rua das Flores, 100',
      });

    expect(resposta.status).toBe(201);
    expect(resposta.body.usuario_id).toBeNull(); // reserva de visitante nao pertence a nenhuma conta
    expect(resposta.body.nome_visitante).toBe('Maria Visitante');
  });

  it('rejeita reserva sem login quando faltam os dados de contato do visitante', async () => {
    const quadra = await criarQuadra();

    const resposta = await request(app)
      .post('/api/reservas')
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00', nome: 'Maria' }); // faltam telefone/email/endereco

    expect(resposta.status).toBe(400);
  });

  it('rejeita reserva com horario que ja conflita com outra existente (regra de negocio)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    // Primeira reserva ocupa das 10h as 11h
    await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    // Segunda reserva tenta um horario que sobrepoe parcialmente (10:30 as 11:30)
    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:30', hora_fim: '11:30' });

    expect(resposta.status).toBe(409); // 409 = conflito de horario
  });

  it('rejeita reserva em quadra que esta em periodo de manutencao (regra de negocio)', async () => {
    const admin = await criarUsuario({ role: 'admin' });
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();

    // Admin cadastra uma manutencao cobrindo o dia da reserva
    await db('manutencoes').insert({
      quadra_id: quadra.id,
      data_inicio: DATA_FUTURA,
      data_fim: DATA_FUTURA,
      tipo: 'preventiva',
      valor_gasto: 0,
    });

    const tokenCliente = gerarTokenTeste(cliente);
    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(409); // 409 = quadra bloqueada por manutencao
    expect(admin).toBeDefined(); // apenas para deixar claro que o admin existe no cenario
  });

  it('rejeita reserva para uma data/hora que ja passou (regra de negocio)', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const resposta = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: '2020-01-01', hora_inicio: '10:00', hora_fim: '11:00' });

    expect(resposta.status).toBe(400); // 400 = requisicao invalida (data no passado)
  });
});

describe('PATCH /api/reservas/:id/cancelar', () => {
  it('permite que o dono da reserva a cancele', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const quadra = await criarQuadra();
    const token = gerarTokenTeste(cliente);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${token}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '14:00', hora_fim: '15:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${token}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.status).toBe('cancelada'); // status deve mudar para cancelada
  });

  it('impede que um cliente cancele reserva de outro cliente (regra de negocio)', async () => {
    const donoDaReserva = await criarUsuario({ role: 'cliente', email: 'dono@teste.com' });
    const outroCliente = await criarUsuario({ role: 'cliente', email: 'outro@teste.com' });
    const quadra = await criarQuadra();
    const tokenDono = gerarTokenTeste(donoDaReserva);
    const tokenOutro = gerarTokenTeste(outroCliente);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenDono}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '16:00', hora_fim: '17:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenOutro}`); // outro cliente tentando cancelar

    expect(resposta.status).toBe(403); // 403 = sem permissao
  });

  it('permite que o admin cancele reserva de qualquer cliente', async () => {
    const cliente = await criarUsuario({ role: 'cliente' });
    const admin = await criarUsuario({ role: 'admin' });
    const quadra = await criarQuadra();
    const tokenCliente = gerarTokenTeste(cliente);
    const tokenAdmin = gerarTokenTeste(admin);

    const criada = await request(app)
      .post('/api/reservas')
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ quadra_id: quadra.id, data: DATA_FUTURA, hora_inicio: '18:00', hora_fim: '19:00' });

    const resposta = await request(app)
      .patch(`/api/reservas/${criada.body.id}/cancelar`)
      .set('Authorization', `Bearer ${tokenAdmin}`);

    expect(resposta.status).toBe(200); // admin pode cancelar reserva de qualquer cliente
  });
});
