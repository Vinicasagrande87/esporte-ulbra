// Seed: cria as quadras de exemplo (volei, futsal, tenis, basquete, futevolei e beach tenis)
exports.seed = async function (knex) {
  // Limpa a tabela antes de repopular
  await knex('quadras').del();

  // Insere as quadras iniciais do complexo
  await knex('quadras').insert([
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Volei 1',
      tipo_esporte: 'volei',
      valor_hora: 80.0,
      ativa: true,
    },
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Futsal 1',
      tipo_esporte: 'futsal',
      valor_hora: 100.0,
      ativa: true,
    },
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Tenis 1',
      tipo_esporte: 'tenis',
      valor_hora: 90.0,
      ativa: true,
    },
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Basquete 1',
      tipo_esporte: 'basquete',
      valor_hora: 85.0,
      ativa: true,
    },
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Futevolei 1',
      tipo_esporte: 'futevolei',
      valor_hora: 95.0,
      ativa: true,
    },
    {
      estabelecimento_id: 1,
      nome: 'Quadra de Beach Tenis 1',
      tipo_esporte: 'beach tenis',
      valor_hora: 95.0,
      ativa: true,
    },
  ]);
};
