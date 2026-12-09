// Seguranca:
// - tabela "tentativas_acesso": guarda tentativas recentes (login errado, pedidos de reserva do site,
//   consultas pelo link) para limitar abuso. Fica no banco porque na Vercel cada requisicao pode cair
//   numa instancia diferente, entao um contador em memoria nao funcionaria.
// - no Postgres (Supabase): liga o RLS em todas as tabelas e tira o acesso dos papeis publicos da
//   API do Supabase (anon/authenticated). O back conecta como dono do banco e nao e afetado; quem
//   tentar ler os dados direto pela API publica do Supabase nao ve nada.

exports.up = async function (knex) {
  await knex.schema.createTable('tentativas_acesso', (table) => {
    table.increments('id');
    table.string('chave', 200).notNullable(); // ex: "login:fulano@x.com", "reserva-publica:IP"
    table.timestamp('criado_em').notNullable().defaultTo(knex.fn.now());
    table.index(['chave', 'criado_em']);
  });

  if (knex.client.config.client === 'pg') {
    await fecharTabelasPublicas(knex);
  }
};

exports.down = async function (knex) {
  await knex.schema.dropTableIfExists('tentativas_acesso');
};

async function fecharTabelasPublicas(knex) {
  const { rows } = await knex.raw("select tablename from pg_tables where schemaname = 'public'");
  for (const { tablename } of rows) {
    await knex.raw('alter table ?? enable row level security', [tablename]);
  }
  // Os papeis anon/authenticated so existem no Supabase; em outro Postgres esta parte e ignorada
  const { rows: papeis } = await knex.raw("select rolname from pg_roles where rolname in ('anon', 'authenticated')");
  if (papeis.length === 2) {
    await knex.raw('revoke all on all tables in schema public from anon, authenticated');
    await knex.raw('revoke all on all sequences in schema public from anon, authenticated');
    await knex.raw('alter default privileges in schema public revoke all on tables from anon, authenticated');
    await knex.raw('alter default privileges in schema public revoke all on sequences from anon, authenticated');
  }
}

exports.fecharTabelasPublicas = fecharTabelasPublicas;
