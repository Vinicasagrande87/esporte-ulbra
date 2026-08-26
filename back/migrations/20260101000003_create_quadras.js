// Migration: cria a tabela "quadras" (volei, futsal, tenis, etc.)
exports.up = function (knex) {
  return knex.schema.createTable('quadras', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('estabelecimento_id')
      .unsigned()
      .references('id')
      .inTable('estabelecimentos')
      .onDelete('CASCADE'); // quadra pertence a um estabelecimento
    table.string('nome').notNullable(); // ex: "Quadra 1 - Society"
    table.string('tipo_esporte').notNullable(); // ex: "volei", "futsal", "tenis"
    table.decimal('valor_hora', 10, 2).notNullable(); // preco fixo por hora de uso
    table.text('descricao'); // detalhes adicionais da quadra
    table.string('foto_url'); // link da foto de capa da quadra
    table.boolean('ativa').notNullable().defaultTo(true); // permite "desativar" sem apagar historico
    table.timestamps(true, true); // created_at / updated_at
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('quadras'); // remove a tabela no rollback
};
