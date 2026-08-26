// Carrega as variaveis de ambiente antes de tudo
require('dotenv').config();

// Importa a fabrica de conexoes do Knex
const knex = require('knex');

// Importa o arquivo de configuracao com os ambientes (development/test/production)
const knexConfig = require('../knexfile');

// Descobre em qual ambiente a aplicacao esta rodando (default: development)
const ambiente = process.env.NODE_ENV || 'development';

// Cria a instancia unica de conexao com o banco, usada em toda a aplicacao
const db = knex(knexConfig[ambiente]);

// Exporta a instancia para ser usada pelos controllers/services
module.exports = db;
