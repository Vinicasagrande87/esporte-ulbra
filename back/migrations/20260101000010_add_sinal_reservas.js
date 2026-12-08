// Migration: reserva passa a exigir confirmacao do admin, com cobranca de um sinal antecipado.
// - estabelecimentos.percentual_sinal: % do valor da reserva cobrado antes da confirmacao (0 = sem sinal)
// - estabelecimentos.chave_pix: chave mostrada ao cliente para pagar o sinal
// - reservas.valor_sinal: valor do sinal calculado na criacao (nao muda se o % for alterado depois)
exports.up = async function (knex) {
  await knex.schema.alterTable('estabelecimentos', (table) => {
    table.decimal('percentual_sinal', 5, 2).notNullable().defaultTo(0);
    table.string('chave_pix');
  });

  await knex.schema.alterTable('reservas', (table) => {
    table.decimal('valor_sinal', 10, 2).notNullable().defaultTo(0);
  });
};

exports.down = async function (knex) {
  await knex.schema.alterTable('reservas', (table) => {
    table.dropColumn('valor_sinal');
  });

  await knex.schema.alterTable('estabelecimentos', (table) => {
    table.dropColumn('percentual_sinal');
    table.dropColumn('chave_pix');
  });
};
