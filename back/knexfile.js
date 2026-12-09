// Carrega as variaveis de ambiente do arquivo .env para process.env
require('dotenv').config();
const path = require('path'); // caminhos absolutos: na Vercel o diretorio atual nao e garantido

// Arquivo de configuracao do Knex: define como conectar ao banco em cada ambiente
// Trocar de SQLite para Postgres/MySQL em producao exige so mudar o bloco "production" abaixo
module.exports = {
  // Ambiente usado no dia a dia de desenvolvimento
  development: {
    client: 'better-sqlite3', // driver do banco (SQLite, zero configuracao de servidor)
    connection: {
      filename: './data/dev.sqlite3', // arquivo local que guarda o banco
    },
    useNullAsDefault: true, // exigido pelo client sqlite no knex
    migrations: {
      directory: path.join(__dirname, 'migrations'), // pasta onde ficam os arquivos de migration
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'), // pasta onde ficam os arquivos de seed (dados iniciais)
    },
  },

  // Ambiente usado quando rodamos a suite de testes automatizados
  test: {
    client: 'better-sqlite3', // mesmo driver do dev, mas banco separado
    connection: {
      filename: './data/test.sqlite3', // banco isolado para nao sujar o de desenvolvimento
    },
    useNullAsDefault: true,
    migrations: {
      directory: path.join(__dirname, 'migrations'),
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'),
    },
  },

  // Ambiente de producao: Postgres (ex: Neon). Aceita uma DATABASE_URL unica (formato que o
  // Neon fornece) ou, se preferir, as variaveis DB_HOST/DB_PORT/DB_USER/DB_PASSWORD/DB_NAME.
  production: {
    client: 'pg', // troca o driver para Postgres
    connection: process.env.DATABASE_URL
      ? { connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } } // Neon exige SSL
      : {
          host: process.env.DB_HOST,
          port: process.env.DB_PORT || 5432,
          user: process.env.DB_USER,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
          ssl: { rejectUnauthorized: false },
        },
    pool: { min: 0, max: 2 }, // poucas conexoes: cada invocacao serverless da Vercel abre sua propria pool
    migrations: {
      directory: path.join(__dirname, 'migrations'),
    },
    seeds: {
      directory: path.join(__dirname, 'seeds'),
    },
  },
};
