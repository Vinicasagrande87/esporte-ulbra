// Carrega as variaveis de ambiente antes de tudo
require('dotenv').config();

// Importa a fabrica de conexoes do Knex
const knex = require('knex');
const { types: tiposPg } = require('pg'); // usado so para normalizar colunas TIME abaixo

// O driver do Postgres devolve colunas TIME como "HH:MM:SS" (ex: "07:00:00"), enquanto o SQLite
// (dev/test) devolve exatamente o texto que foi salvo, "HH:MM" (ex: "07:00"). Sem normalizar aqui,
// qualquer comparacao de horario (ex: pintar o slot ocupado no calendario) quebra so em producao.
// 1083 = OID do tipo "time without time zone" no Postgres.
tiposPg.setTypeParser(1083, (valor) => valor.slice(0, 5));

// O driver do Postgres converte colunas DATE num objeto Date do JS, que vira um timestamp completo
// feio (ex: "2026-08-31T00:00:00.000Z") quando serializado em JSON; o SQLite devolve o texto puro
// "2026-08-31" como foi salvo. Aqui a gente intercepta o valor cru (ja no formato "YYYY-MM-DD" que
// o Postgres manda na conexao) e devolve ele direto, sem deixar o driver converter para Date.
// 1082 = OID do tipo "date" no Postgres.
tiposPg.setTypeParser(1082, (valor) => valor);

// Importa o arquivo de configuracao com os ambientes (development/test/production)
const knexConfig = require('../knexfile');

// Descobre em qual ambiente a aplicacao esta rodando (default: development)
const ambiente = process.env.NODE_ENV || 'development';

// Cria a instancia unica de conexao com o banco, usada em toda a aplicacao
const db = knex(knexConfig[ambiente]);

// Exporta a instancia para ser usada pelos controllers/services
module.exports = db;
