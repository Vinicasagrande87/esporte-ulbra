// Migration: cria a tabela "reservas" (a agenda propriamente dita)
// Toda reserva - avulsa ou gerada por uma recorrencia - vira uma linha aqui.
exports.up = function (knex) {
  return knex.schema.createTable('reservas', (table) => {
    table.increments('id').primary(); // chave primaria
    table
      .integer('quadra_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('quadras')
      .onDelete('CASCADE'); // reserva pertence a uma quadra
    table
      .integer('usuario_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('usuarios')
      .onDelete('CASCADE'); // reserva pertence a um cliente
    table
      .integer('recorrencia_id')
      .unsigned()
      .nullable() // null = reserva avulsa, preenchido = veio de uma recorrencia
      .references('id')
      .inTable('reservas_recorrentes')
      .onDelete('SET NULL'); // se a recorrencia for apagada, a ocorrencia isolada continua existindo
    table.date('data').notNullable(); // dia da reserva
    table.time('hora_inicio').notNullable(); // horario de inicio
    table.time('hora_fim').notNullable(); // horario de fim
    table
      .enu('status', ['pendente', 'confirmada', 'cancelada'])
      .notNullable()
      .defaultTo('pendente'); // situacao da reserva na agenda
    table
      .enu('status_pagamento', ['pendente', 'pago'])
      .notNullable()
      .defaultTo('pendente'); // controle manual de pagamento (sem gateway por enquanto)
    table.string('forma_pagamento'); // texto livre: dinheiro, pix, cartao...
    table.decimal('valor_cobrado', 10, 2).notNullable(); // valor da reserva no momento da criacao
    table.timestamps(true, true); // created_at / updated_at

    // Evita duas reservas identicas (mesma quadra, dia e hora de inicio) por engano
    table.unique(['quadra_id', 'data', 'hora_inicio']);
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('reservas'); // desfaz no rollback
};
