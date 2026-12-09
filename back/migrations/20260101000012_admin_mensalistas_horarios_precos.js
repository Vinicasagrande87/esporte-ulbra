// Reestruturacao para o novo modelo de uso:
// - cliente avulso nao tem mais conta: informa nome/telefone na propria reserva
// - mensalista e cadastrado pela equipe e tem as datas reservadas por ela
// - login so para a equipe: "admin" (tudo) e "funcionario" (so reservas)
// - horario de funcionamento por quadra/dia da semana + excecoes por data, configuravel pelo admin
// - faixas de preco por quadra/dia/horario (o valor_hora da quadra vira o preco base)
// - reserva pendente expira sozinha depois de X horas sem confirmacao
// - historico de alteracoes feitas pela equipe

function ehPostgres(knex) {
  return knex.client.dialect === 'postgresql';
}

// O SQLite (dev/test) precisa recriar a tabela de usuarios para trocar o CHECK do papel, e isso so e
// seguro com as foreign keys desligadas (senao o DROP TABLE apagaria em cascata as reservas). Esse
// PRAGMA nao funciona dentro de transacao, por isso a migration controla a propria transacao.
exports.config = { transaction: false };

// SQLite: recria "usuarios" com o CHECK de papel aceitando "funcionario"
async function recriarUsuariosSqlite(knex) {
  const { sql } = await knex('sqlite_master').where({ type: 'table', name: 'usuarios' }).first();
  const novoSql = sql
    .replace(/CREATE TABLE [`"]?usuarios[`"]?/, 'CREATE TABLE `usuarios_novo`')
    .replace(/in\s*\(\s*'admin'\s*,\s*'cliente'\s*\)/, "in ('admin', 'funcionario', 'cliente')");

  await knex.raw('PRAGMA foreign_keys = OFF');
  try {
    await knex.transaction(async (trx) => {
      await trx.raw(novoSql);
      await trx.raw('INSERT INTO usuarios_novo SELECT * FROM usuarios');
      await trx.raw('DROP TABLE usuarios');
      await trx.raw('ALTER TABLE usuarios_novo RENAME TO usuarios');
      await trx.raw('CREATE UNIQUE INDEX IF NOT EXISTS `usuarios_email_unique` on `usuarios` (`email`)');
    });
  } finally {
    await knex.raw('PRAGMA foreign_keys = ON');
  }
}

exports.up = async function (knex) {
  if (!ehPostgres(knex)) {
    await recriarUsuariosSqlite(knex);
  }
  await knex.transaction((trx) => aplicar(trx));
};

async function aplicar(knex) {
  // ---------------------------------------------------------------- usuarios: novo papel + ativo
  if (ehPostgres(knex)) {
    // knex cria o enum como CHECK constraint no Postgres; troca a constraint pela nova lista
    await knex.raw('ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_role_check');
    await knex.raw("ALTER TABLE usuarios ADD CONSTRAINT usuarios_role_check CHECK (role IN ('admin', 'funcionario', 'cliente'))");
  }
  await knex.schema.alterTable('usuarios', (table) => {
    table.boolean('ativo').notNullable().defaultTo(true); // desativar um funcionario corta o acesso na hora
  });

  // ---------------------------------------------------------------- estabelecimento: contato e expiracao
  await knex.schema.alterTable('estabelecimentos', (table) => {
    table.string('whatsapp'); // numero do complexo (so digitos, com DDD) para o cliente mandar o comprovante
    table.integer('horas_expiracao_pendente').notNullable().defaultTo(24); // 0 = pendente nunca expira
  });

  // ---------------------------------------------------------------- mensalistas
  await knex.schema.createTable('mensalistas', (table) => {
    table.increments('id').primary();
    table
      .integer('estabelecimento_id')
      .unsigned()
      .notNullable()
      .references('id')
      .inTable('estabelecimentos')
      .onDelete('CASCADE');
    table.string('nome').notNullable();
    table.string('telefone').notNullable();
    table.text('observacao'); // ex: "time da empresa X, paga dia 5"
    table.boolean('ativo').notNullable().defaultTo(true);
    table.timestamps(true, true);
  });

  // ---------------------------------------------------------------- reservas
  await knex.schema.alterTable('reservas', (table) => {
    table
      .integer('mensalista_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('mensalistas')
      .onDelete('SET NULL'); // preenchido = reserva de mensalista (nome/telefone vem do cadastro dele)
    table.string('codigo', 16).nullable().unique(); // codigo do link que o cliente avulso usa para acompanhar
    table.string('motivo_cancelamento'); // ex: "expirada", "recusada", "cancelada pelo cliente"
    table.text('observacao'); // anotacao interna da equipe
  });

  // O unique (quadra, data, hora_inicio) antigo valia tambem para reserva cancelada: depois de
  // cancelar, ninguem conseguia reservar o mesmo horario de novo. Troca por um indice unico parcial,
  // que so considera reservas ativas (e ainda segura duas reservas identicas criadas ao mesmo tempo).
  if (ehPostgres(knex)) {
    await knex.raw('ALTER TABLE reservas DROP CONSTRAINT IF EXISTS reservas_quadra_id_data_hora_inicio_unique');
  }
  await knex.raw('DROP INDEX IF EXISTS reservas_quadra_id_data_hora_inicio_unique');
  await knex.raw(
    "CREATE UNIQUE INDEX reservas_ativas_unicas ON reservas (quadra_id, data, hora_inicio) WHERE status <> 'cancelada'"
  );

  // ---------------------------------------------------------------- horario de funcionamento
  await knex.schema.createTable('horarios_funcionamento', (table) => {
    table.increments('id').primary();
    table.integer('quadra_id').unsigned().notNullable().references('id').inTable('quadras').onDelete('CASCADE');
    table.integer('dia_semana').notNullable(); // 0 = domingo ... 6 = sabado; sem linha no dia = fechado
    table.time('hora_abertura').notNullable();
    table.time('hora_fechamento').notNullable(); // pode ser "24:00" (fecha a meia-noite)
    table.unique(['quadra_id', 'dia_semana']);
  });

  // Excecao por data: fecha o dia ou muda o horario so naquele dia (quadra_id null = todas as quadras)
  await knex.schema.createTable('excecoes_horario', (table) => {
    table.increments('id').primary();
    table.integer('quadra_id').unsigned().nullable().references('id').inTable('quadras').onDelete('CASCADE');
    table.date('data').notNullable();
    table.boolean('fechado').notNullable().defaultTo(true);
    table.time('hora_abertura'); // so usados quando fechado = false
    table.time('hora_fechamento');
    table.string('motivo'); // ex: "Feriado", "Evento"
    table.timestamps(true, true);
  });

  // Mantem o comportamento atual (todo dia das 07:00 as 23:00) para as quadras ja cadastradas
  const quadras = await knex('quadras').select('id');
  const horarios = [];
  for (const { id } of quadras) {
    for (let dia = 0; dia <= 6; dia++) {
      horarios.push({ quadra_id: id, dia_semana: dia, hora_abertura: '07:00', hora_fechamento: '23:00' });
    }
  }
  if (horarios.length) {
    await knex('horarios_funcionamento').insert(horarios);
  }

  // ---------------------------------------------------------------- faixas de preco
  // Ex: quadra 1, segunda, 18:00-23:00, R$ 120/h. Fora de qualquer faixa vale o valor_hora da quadra.
  await knex.schema.createTable('faixas_preco', (table) => {
    table.increments('id').primary();
    table.integer('quadra_id').unsigned().notNullable().references('id').inTable('quadras').onDelete('CASCADE');
    table.integer('dia_semana').notNullable();
    table.time('hora_inicio').notNullable();
    table.time('hora_fim').notNullable();
    table.decimal('valor_hora', 10, 2).notNullable();
    table.timestamps(true, true);
  });

  // ---------------------------------------------------------------- historico
  await knex.schema.createTable('historico', (table) => {
    table.increments('id').primary();
    table.integer('usuario_id').unsigned().nullable().references('id').inTable('usuarios').onDelete('SET NULL');
    table.string('usuario_nome'); // copia do nome, para o registro continuar legivel se o usuario sair
    table.string('acao').notNullable(); // ex: "reserva.confirmada", "preco.alterado"
    table.text('descricao').notNullable(); // frase pronta para exibir
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    table.index('created_at');
  });
}

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('historico');
  await knex.schema.dropTableIfExists('faixas_preco');
  await knex.schema.dropTableIfExists('excecoes_horario');
  await knex.schema.dropTableIfExists('horarios_funcionamento');

  await knex.raw('DROP INDEX IF EXISTS reservas_ativas_unicas');
  await knex.schema.alterTable('reservas', (table) => {
    table.dropForeign(['mensalista_id']);
    table.dropColumn('mensalista_id');
    table.dropUnique(['codigo']);
    table.dropColumn('codigo');
    table.dropColumn('motivo_cancelamento');
    table.dropColumn('observacao');
    table.unique(['quadra_id', 'data', 'hora_inicio']);
  });
  await knex.schema.dropTableIfExists('mensalistas');

  await knex.schema.alterTable('estabelecimentos', (table) => {
    table.dropColumn('whatsapp');
    table.dropColumn('horas_expiracao_pendente');
  });
  await knex.schema.alterTable('usuarios', (table) => {
    table.dropColumn('ativo');
  });
};
