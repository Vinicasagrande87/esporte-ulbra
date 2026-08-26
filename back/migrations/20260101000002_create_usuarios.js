// Migration: cria a tabela "usuarios" (tanto admin quanto cliente ficam nesta mesma tabela)
exports.up = function (knex) {
  return knex.schema.createTable('usuarios', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('estabelecimento_id')
      .unsigned() // numero sempre positivo
      .references('id') // referencia a coluna "id"
      .inTable('estabelecimentos') // da tabela "estabelecimentos"
      .onDelete('CASCADE'); // se o estabelecimento for excluido, remove os usuarios ligados
    table.string('nome').notNullable(); // nome completo do usuario
    table.string('email').notNullable().unique(); // email usado para login, nao pode repetir
    table.string('senha_hash').notNullable(); // senha ja criptografada (nunca texto puro)
    table.string('telefone'); // telefone de contato (opcional)
    table.enu('role', ['admin', 'cliente']).notNullable().defaultTo('cliente'); // papel de acesso
    table.timestamps(true, true); // created_at / updated_at
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('usuarios'); // desfaz a criacao da tabela
};
