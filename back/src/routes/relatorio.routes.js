// Rotas de relatorios: acesso restrito ao admin
const express = require('express'); // framework de rotas HTTP
const relatorioController = require('../controllers/relatorioController'); // logica dos relatorios
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

router.use(auth, isAdmin); // toda rota de relatorio exige login E ser admin

router.get('/faturamento', relatorioController.faturamento); // total faturado por quadra no periodo
router.get('/ocupacao', relatorioController.ocupacao); // total de reservas por quadra no periodo
router.get('/manutencoes', relatorioController.gastoManutencao); // total gasto com manutencao por quadra
router.get('/gastos-operacionais', relatorioController.gastoOperacional); // total de despesas por categoria
router.get('/resumo-financeiro', relatorioController.resumoFinanceiro); // faturamento x gastos x lucro do periodo

module.exports = router; // exporta o roteador
