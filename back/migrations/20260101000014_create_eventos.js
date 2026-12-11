// Eventos: o admin reserva quadras (e o estadio de futebol) para um evento da Ulbra.
// As quadras do evento ficam indisponiveis para locacao no periodo: o dia todo (hora_inicio vazia)
// ou so num horario, repetido em cada dia de data_inicio a data_fim.
// O estadio nao e alugado pelo site, entao entra so como marcacao no evento (coluna "estadio").
const { fecharTabelasPublicas } = require('./20260101000013_seguranca_limites_e_rls');

exports.up = async function (knex) {
  await knex.schema.createTable('eventos', (table) => {
    table.increments('id').primary();
    table.string('nome', 120).notNullable(); // ex: "Jogos Universitarios"
    table.string('descricao', 500); // observacao interna
    table.string('data_inicio', 10).notNullable(); // YYYY-MM-DD
    table.string('data_fim', 10).notNullable(); // YYYY-MM-DD (igual a data_inicio = um dia so)
    table.string('hora_inicio', 5); // null = dia todo
    table.string('hora_fim', 5);
    table.boolean('estadio').notNullable().defaultTo(false); // usa o estadio de futebol
    table.string('criado_por', 120); // nome de quem cadastrou
    table.timestamps(true, true);
    table.index(['data_inicio', 'data_fim']);
  });

  await knex.schema.createTable('evento_quadras', (table) => {
    table.integer('evento_id').unsigned().notNullable().references('id').inTable('eventos').onDelete('CASCADE');
    table.integer('quadra_id').unsigned().notNullable().references('id').inTable('quadras').onDelete('CASCADE');
    table.primary(['evento_id', 'quadra_id']);
  });

  if (knex.client.config.client === 'pg') {
    await fecharTabelasPublicas(knex); // RLS ligado e sem acesso pela API publica, como as outras tabelas
  }
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('evento_quadras');
  await knex.schema.dropTableIfExists('eventos');
};
