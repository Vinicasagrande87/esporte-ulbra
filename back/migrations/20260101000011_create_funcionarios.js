// Migration: cadastro de funcionarios (custo fixo mensal). O sistema gera sozinho a despesa
// operacional (categoria "funcionarios") de cada um ativo, uma vez por mes, sem precisar lancar
// na mao - so precisa manter o cadastro (nome + salario) atualizado.
exports.up = async function (knex) {
  await knex.schema.createTable('funcionarios', (table) => {
    table.increments('id').primary();
    table
      .integer('estabelecimento_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('estabelecimentos')
      .onDelete('CASCADE');
    table.string('nome').notNullable();
    table.decimal('salario', 10, 2).notNullable();
    table.boolean('ativo').notNullable().defaultTo(true); // inativo = nao gera mais despesa nova, mas preserva o historico
    table.timestamps(true, true);
  });

  // Liga cada despesa gerada automaticamente ao funcionario que a originou, pra saber quais
  // meses ja foram gerados (e evitar duplicar) sem depender so de comparar texto da descricao
  await knex.schema.alterTable('despesas', (table) => {
    table
      .integer('funcionario_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('funcionarios')
      .onDelete('SET NULL'); // se o funcionario for apagado, a despesa historica continua existindo
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('despesas', (table) => {
    table.dropColumn('funcionario_id');
  });
  await knex.schema.dropTableIfExists('funcionarios');
};
