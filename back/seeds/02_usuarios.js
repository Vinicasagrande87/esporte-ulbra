// Seed: cria um admin e um funcionario de exemplo para testes manuais no ambiente local.
// (cliente nao tem conta: reserva pelo site com nome e telefone)
// Nunca rode este seed em producao: as senhas abaixo sao publicas.
const bcrypt = require('bcryptjs'); // biblioteca usada para gerar o hash da senha

exports.seed = async function (knex) {
  // Limpa a tabela antes de repopular (evita duplicar em execucoes repetidas)
  await knex('usuarios').del();

  await knex('usuarios').insert([
    {
      estabelecimento_id: 1,
      nome: 'Administrador',
      email: 'admin@esporteulbra.com',
      senha_hash: await bcrypt.hash('esporte123', 10),
      role: 'admin', // acesso total ao sistema
    },
    {
      estabelecimento_id: 1,
      nome: 'Funcionario Exemplo',
      email: 'funcionario@esporteulbra.com',
      senha_hash: await bcrypt.hash('funcionario123', 10),
      role: 'funcionario', // so reservas e mensalistas
    },
  ]);
};
