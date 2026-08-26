// Migration: permite anexar o comprovante (PDF/foto da conta de luz, agua, etc) numa despesa
exports.up = function (knex) {
  return knex.schema.alterTable('despesas', (table) => {
    table.string('comprovante_url'); // caminho publico do arquivo enviado, ou null se nao anexou
  });
};

exports.down = function (knex) {
  return knex.schema.alterTable('despesas', (table) => {
    table.dropColumn('comprovante_url');
  });
};
