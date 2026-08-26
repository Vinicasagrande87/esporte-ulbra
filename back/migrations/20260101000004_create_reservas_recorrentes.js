// Migration: cria a tabela "reservas_recorrentes" (o "molde" de uma reserva fixa semanal)
// Cada linha aqui gera varias linhas na tabela "reservas" (uma por semana), mantendo
// o vinculo pelo campo reservas.recorrencia_id para permitir cancelar uma data isolada.
exports.up = function (knex) {
  return knex.schema.createTable('reservas_recorrentes', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('quadra_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('quadras')
      .onDelete('CASCADE'); // recorrencia pertence a uma quadra
    table
      .integer('usuario_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('usuarios')
      .onDelete('CASCADE'); // recorrencia pertence a um cliente
    table.integer('dia_semana').notNullable(); // 0 = domingo ... 6 = sabado
    table.time('hora_inicio').notNullable(); // horario de inicio do horario fixo
    table.time('hora_fim').notNullable(); // horario de fim do horario fixo
    table.date('data_inicio').notNullable(); // a partir de qual data a recorrencia vale
    table.date('data_fim'); // ate qual data vale (null = por tempo indeterminado)
    table.boolean('ativa').notNullable().defaultTo(true); // permite encerrar a serie sem apagar historico
    table.timestamps(true, true); // created_at / updated_at
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('reservas_recorrentes'); // desfaz no rollback
};
