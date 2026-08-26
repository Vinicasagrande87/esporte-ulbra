// Seed: garante que exista um estabelecimento "base" com id = 1
exports.seed = async function (knex) {
  // Apaga tudo que ja existe na tabela antes de inserir de novo (seed idempotente)
  await knex('estabelecimentos').del();

  // Insere o complexo esportivo padrao
  await knex('estabelecimentos').insert({
    id: 1, // fixa o id para os outros seeds poderem referenciar
    nome: 'Complexo Esportivo Central', // nome de exibicao
    endereco: 'Rua das Quadras, 123', // endereco de exemplo
  });
};
