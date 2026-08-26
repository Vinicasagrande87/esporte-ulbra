// Migration: cria a tabela "estabelecimentos"
// Hoje o sistema atende um unico complexo esportivo, mas ja modelamos essa tabela
// para permitir, no futuro, cadastrar mais de uma unidade sem precisar redesenhar o banco.
exports.up = function (knex) {
  // knex.schema.createTable monta o "CREATE TABLE" de forma independente do banco usado
  return knex.schema.createTable('estabelecimentos', (table) => {
    table.increments('id').primary(); // chave primaria auto-incremento
    table.string('nome').notNullable(); // nome do complexo esportivo
    table.string('endereco'); // endereco do complexo (opcional)
    table.timestamps(true, true); // cria created_at e updated_at preenchidos automaticamente
  });
};

// Funcao inversa: desfaz o que o "up" fez, usada em rollback
exports.down = function (knex) {
  return knex.schema.dropTableIfExists('estabelecimentos'); // remove a tabela se existir
};
