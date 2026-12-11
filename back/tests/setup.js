// Funcoes auxiliares compartilhadas pelos arquivos de teste
const bcrypt = require('bcryptjs'); // usado para gerar senhas de teste ja criptografadas
const jwt = require('jsonwebtoken'); // usado para gerar tokens de teste sem passar pela rota de login
const db = require('../src/db'); // conexao com o banco de TESTE (NODE_ENV=test no script "test")

// Roda as migrations no banco de teste, garantindo que as tabelas existam antes dos testes
async function prepararBanco() {
  await db.migrate.latest(); // aplica todas as migrations pendentes
}

// Limpa todas as tabelas entre um teste e outro, respeitando a ordem por causa das foreign keys
// (tabelas "filhas" primeiro, "pais" por ultimo)
async function limparBanco() {
  await db('tentativas_acesso').del();
  await db('historico').del();
  await db('reservas').del(); // depende de quadras, usuarios, mensalistas e reservas_recorrentes
  await db('reservas_recorrentes').del();
  await db('mensalistas').del();
  await db('faixas_preco').del();
  await db('excecoes_horario').del();
  await db('horarios_funcionamento').del();
  await db('manutencoes').del();
  await db('evento_quadras').del();
  await db('eventos').del();
  await db('despesas').del();
  await db('funcionarios').del();
  await db('quadras').del();
  await db('usuarios').del();
  await db('estabelecimentos').del(); // tabela raiz, sem dependencias
}

// Cria um estabelecimento padrao com id fixo = 1, usado como base pelos testes.
// O id e forcado explicitamente porque o SQLite nao reseta o auto-incremento
// apos um "delete()" entre testes, e os outros helpers assumem estabelecimento_id = 1.
// Expiracao de pendentes desligada por padrao, para nao interferir nos testes que nao tratam disso.
async function criarEstabelecimento(campos = {}) {
  await db('estabelecimentos').insert({ id: 1, nome: 'Complexo de Teste', horas_expiracao_pendente: 0, ...campos });
  return 1;
}

// Cria um usuario da equipe direto no banco (sem passar pela rota HTTP) e devolve o registro criado
async function criarUsuario({ role = 'funcionario', email, senha = 'senha123', ativo = true } = {}) {
  const senhaHash = await bcrypt.hash(senha, 4); // custo baixo: so deixa os testes mais rapidos
  const [{ id }] = await db('usuarios')
    .insert({
      estabelecimento_id: 1,
      nome: role === 'admin' ? 'Admin Teste' : 'Funcionario Teste',
      email: email || `${role}-${Date.now()}-${Math.random().toString(36).slice(2)}@teste.com`,
      senha_hash: senhaHash,
      role,
      ativo,
    })
    .returning('id');
  return db('usuarios').where({ id }).first();
}

// Cria uma quadra de teste ativa, aberta todos os dias no horario informado, e devolve o registro
async function criarQuadra({ valor_hora = 100, abertura = '07:00', fechamento = '23:00' } = {}) {
  const [{ id }] = await db('quadras')
    .insert({
      estabelecimento_id: 1,
      nome: 'Quadra Teste',
      tipo_esporte: 'futsal',
      valor_hora,
      ativa: true,
    })
    .returning('id');
  await db('horarios_funcionamento').insert(
    [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ quadra_id: id, dia_semana: dia, hora_abertura: abertura, hora_fechamento: fechamento }))
  );
  return db('quadras').where({ id }).first();
}

// Cria um mensalista de teste
async function criarMensalista({ nome = 'Joao Mensalista', telefone = '51999990000' } = {}) {
  const [{ id }] = await db('mensalistas').insert({ estabelecimento_id: 1, nome, telefone }).returning('id');
  return db('mensalistas').where({ id }).first();
}

// Gera um token JWT valido para o usuario informado, do mesmo jeito que o authController faz no login
function gerarTokenTeste(usuario) {
  return jwt.sign(
    { id: usuario.id, role: usuario.role, estabelecimento_id: usuario.estabelecimento_id },
    process.env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

// Exporta as funcoes para serem usadas nos arquivos de teste
module.exports = {
  db,
  prepararBanco,
  limparBanco,
  criarEstabelecimento,
  criarUsuario,
  criarQuadra,
  criarMensalista,
  gerarTokenTeste,
};
