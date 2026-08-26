// Migration: permite reserva sem login (visitante avulso), guardando os dados de contato
// direto na reserva. usuario_id passa a ser opcional: preenchido quando quem reservou estava
// logado, nulo quando foi um visitante que so informou nome/telefone/email/endereco.
exports.up = async function (knex) {
  await knex.schema.alterTable('reservas', (table) => {
    table.string('nome_visitante'); // nome completo informado pelo visitante sem login
    table.string('telefone_visitante'); // telefone de contato
    table.string('email_visitante'); // email de contato
    table.string('endereco_visitante'); // endereco informado pelo visitante
  });

  // SQLite nao permite alterar NOT NULL de uma coluna com ALTER COLUMN direto; o knex recria
  // a tabela por baixo dos panos quando usamos alter() aqui, entao isso e seguro mesmo com dados existentes.
  await knex.schema.alterTable('reservas', (table) => {
    table.integer('usuario_id').unsigned().nullable().alter(); // null = reserva de visitante sem conta
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('reservas', (table) => {
    table.dropColumn('nome_visitante');
    table.dropColumn('telefone_visitante');
    table.dropColumn('email_visitante');
    table.dropColumn('endereco_visitante');
  });

  await knex.schema.alterTable('reservas', (table) => {
    table.integer('usuario_id').unsigned().notNullable().alter();
  });
};
