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
  await db('reservas').del(); // depende de quadras, usuarios e reservas_recorrentes
  await db('reservas_recorrentes').del(); // depende de quadras e usuarios
  await db('manutencoes').del(); // depende de quadras
  await db('quadras').del(); // depende de estabelecimentos
  await db('usuarios').del(); // depende de estabelecimentos
  await db('estabelecimentos').del(); // tabela raiz, sem dependencias
}

// Cria um estabelecimento padrao com id fixo = 1, usado como base pelos testes.
// O id e forcado explicitamente porque o SQLite nao reseta o auto-incremento
// apos um "delete()" entre testes, e os outros helpers assumem estabelecimento_id = 1.
async function criarEstabelecimento() {
  await db('estabelecimentos').insert({ id: 1, nome: 'Complexo de Teste' });
  return 1;
}

// Cria um usuario direto no banco (sem passar pela rota HTTP) e devolve o registro criado
async function criarUsuario({ role = 'cliente', email, senha = 'senha123' } = {}) {
  const senhaHash = await bcrypt.hash(senha, 10); // criptografa a senha de teste
  const [id] = await db('usuarios').insert({
    estabelecimento_id: 1,
    nome: role === 'admin' ? 'Admin Teste' : 'Cliente Teste',
    email: email || `${role}-${Date.now()}@teste.com`, // email unico para nao colidir entre testes
    senha_hash: senhaHash,
    role,
  });
  return db('usuarios').where({ id }).first();
}

// Cria uma quadra de teste ativa e devolve o registro criado
async function criarQuadra({ valor_hora = 100 } = {}) {
  const [id] = await db('quadras').insert({
    estabelecimento_id: 1,
    nome: 'Quadra Teste',
    tipo_esporte: 'futsal',
    valor_hora,
    ativa: true,
  });
  return db('quadras').where({ id }).first();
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
  gerarTokenTeste,
};
