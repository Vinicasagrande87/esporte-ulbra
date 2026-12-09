// Rotas de reservas. Publicas: ver a grade de horarios/valores, pedir reserva com nome e telefone e
// acompanhar/cancelar pelo link. O resto e da equipe (admin e funcionarios).
const express = require('express'); // framework de rotas HTTP
const reservaController = require('../controllers/reservaController');
const auth = require('../middlewares/auth'); // exige token valido
const authOpcional = require('../middlewares/authOpcional'); // preenche req.usuario se vier token, mas nao exige
const isEquipe = require('../middlewares/isEquipe'); // admin ou funcionario

const router = express.Router();

// Publicas
router.get('/disponibilidade', authOpcional, reservaController.disponibilidade); // equipe recebe os detalhes
router.post('/publica', reservaController.criarPublica); // cliente avulso: nasce pendente
router.get('/publica/:codigo', reservaController.buscarPublica); // link de acompanhamento
router.patch('/publica/:codigo/cancelar', reservaController.cancelarPublica); // cliente desiste (so pendente)

// Equipe
router.use(auth, isEquipe);
router.get('/', reservaController.listar);
router.get('/agenda', reservaController.agenda); // grade do dia com todas as quadras
router.get('/nao-visualizadas/contagem', reservaController.contarNaoVisualizadas);
router.get('/nao-visualizadas', reservaController.listarNaoVisualizadas);
router.patch('/marcar-visualizadas', reservaController.marcarVisualizadas);
router.post('/', reservaController.criar); // ja nasce confirmada
router.post('/lote', reservaController.criarLote); // varias datas de um mensalista
router.patch('/:id', reservaController.atualizar);
router.patch('/:id/confirmar', reservaController.confirmar);
router.patch('/:id/cancelar', reservaController.cancelar);
router.patch('/:id/pagamento', reservaController.atualizarPagamento);

module.exports = router;
