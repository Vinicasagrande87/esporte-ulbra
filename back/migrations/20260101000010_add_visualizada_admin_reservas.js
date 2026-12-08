// Migration: marca se o admin ja viu a reserva na Agenda Geral (usado pelo aviso/badge de novas reservas)
exports.up = function (knex) {
  return knex.schema.alterTable('reservas', (table) => {
    table.boolean('visualizada_admin').notNullable().defaultTo(false);
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('reservas', (table) => {
    table.dropColumn('visualizada_admin');
  });
};
