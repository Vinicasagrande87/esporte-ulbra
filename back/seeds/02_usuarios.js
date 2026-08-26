// Seed: cria um usuario admin e um usuario cliente de exemplo para testes manuais
const bcrypt = require('bcryptjs'); // biblioteca usada para gerar o hash da senha

exports.seed = async function (knex) {
  // Limpa a tabela antes de repopular (evita duplicar em execucoes repetidas)
  await knex('usuarios').del();

  // Gera o hash das senhas de exemplo (nunca gravar senha em texto puro no banco)
  const senhaAdminHash = await bcrypt.hash('esporte123', 10); // 10 = custo do algoritmo bcrypt
  const senhaClienteHash = await bcrypt.hash('cliente123', 10);

  // Insere os dois usuarios de exemplo
  await knex('usuarios').insert([
    {
      estabelecimento_id: 1, // vinculado ao estabelecimento criado no seed anterior
      nome: 'Administrador',
      email: 'admin@esporteulbra.com',
      senha_hash: senhaAdminHash,
      role: 'admin', // acesso total ao sistema
    },
    {
      estabelecimento_id: 1,
      nome: 'Cliente Exemplo',
      email: 'cliente@quadras.com',
      senha_hash: senhaClienteHash,
      role: 'cliente', // acesso restrito a agenda e valores
    },
  ]);
};
