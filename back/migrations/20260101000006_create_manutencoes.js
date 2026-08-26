// Migration: cria a tabela "manutencoes"
// Enquanto uma quadra esta em manutencao, ela fica bloqueada para novas reservas
// no periodo informado (ver regra de negocio no reservaService.js).
exports.up = function (knex) {
  return knex.schema.createTable('manutencoes', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('quadra_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('quadras')
      .onDelete('CASCADE'); // manutencao pertence a uma quadra
    table.date('data_inicio').notNullable(); // primeiro dia bloqueado
    table.date('data_fim').notNullable(); // ultimo dia bloqueado
    table.enu('tipo', ['preventiva', 'corretiva']).notNullable(); // natureza da manutencao
    table.text('descricao'); // detalhes do que foi/sera feito
    table.decimal('valor_gasto', 10, 2).notNullable().defaultTo(0); // custo da manutencao
    table.timestamps(true, true); // created_at / updated_at
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('manutencoes'); // desfaz no rollback
};
