// Arquivo que junta todas as rotas da aplicacao em um so lugar
const express = require('express'); // framework de rotas HTTP

const authRoutes = require('./auth.routes'); // rotas de cadastro/login
const quadraRoutes = require('./quadra.routes'); // rotas de quadras
const reservaRoutes = require('./reserva.routes'); // rotas de reservas avulsas
const recorrenciaRoutes = require('./recorrencia.routes'); // rotas de reservas recorrentes
const manutencaoRoutes = require('./manutencao.routes'); // rotas de manutencao
const despesaRoutes = require('./despesa.routes'); // rotas de despesas operacionais
const funcionarioRoutes = require('./funcionario.routes'); // rotas de funcionarios (custo fixo mensal)
const relatorioRoutes = require('./relatorio.routes'); // rotas de relatorios
const configuracaoRoutes = require('./configuracao.routes'); // % do sinal e chave pix

const router = express.Router(); // roteador principal da API

router.use('/auth', authRoutes); // ex: POST /auth/login
router.use('/quadras', quadraRoutes); // ex: GET /quadras
router.use('/reservas', reservaRoutes); // ex: POST /reservas
router.use('/recorrencias', recorrenciaRoutes); // ex: POST /recorrencias
router.use('/manutencoes', manutencaoRoutes); // ex: GET /manutencoes
router.use('/despesas', despesaRoutes); // ex: GET /despesas
router.use('/funcionarios', funcionarioRoutes); // ex: GET /funcionarios
router.use('/relatorios', relatorioRoutes); // ex: GET /relatorios/faturamento
router.use('/configuracao', configuracaoRoutes); // ex: GET /configuracao

module.exports = router; // exporta o roteador principal
