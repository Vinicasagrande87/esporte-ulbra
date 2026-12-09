// Seed: cria as quadras de exemplo (volei, futsal, tenis, basquete, futevolei e beach tenis)
exports.seed = async function (knex) {
  // Limpa as tabelas antes de repopular
  await knex('faixas_preco').del();
  await knex('horarios_funcionamento').del();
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

  // Todas abertas todos os dias das 07:00 as 23:00
  const quadras = await knex('quadras').select('id');
  await knex('horarios_funcionamento').insert(
    quadras.flatMap(({ id }) =>
      [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ quadra_id: id, dia_semana: dia, hora_abertura: '07:00', hora_fechamento: '23:00' }))
    )
  );
};
