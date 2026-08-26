// Migration: cria a tabela "despesas" (gastos operacionais do complexo: agua, luz, funcionarios...)
// Diferente de "manutencoes" (que e um gasto ligado a uma quadra especifica), despesa e um
// custo geral do negocio, usado no relatorio de resumo financeiro (faturamento - gastos = lucro).
exports.up = function (knex) {
  return knex.schema.createTable('despesas', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('estabelecimento_id')
      .unsigned()
      .references('id')
      .inTable('estabelecimentos')
      .onDelete('CASCADE'); // despesa pertence ao estabelecimento
    table.enu('categoria', ['agua', 'luz', 'funcionarios', 'outro']).notNullable(); // tipo do gasto
    table.string('descricao'); // detalhe opcional (ex: "salario recepcionista - agosto")
    table.decimal('valor', 10, 2).notNullable(); // valor gasto
    table.date('data').notNullable(); // mes/dia de referencia do gasto, usado nos filtros de periodo
    table.timestamps(true, true); // created_at / updated_at
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('despesas'); // desfaz no rollback
};
