// Rotas de reservas avulsas (a agenda). So a disponibilidade e publica (a vitrine do site mostra
// livre/ocupado sem login); reservar exige conta, e a reserva do cliente aguarda o admin confirmar.
const express = require('express'); // framework de rotas HTTP
const reservaController = require('../controllers/reservaController'); // logica da agenda
const auth = require('../middlewares/auth'); // exige token valido
const authOpcional = require('../middlewares/authOpcional'); // preenche req.usuario se vier token, mas nao exige
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

// Publica: qualquer um ve os horarios livres/ocupados. Com token, o dono/admin recebem mais detalhes.
router.get('/disponibilidade', authOpcional, reservaController.disponibilidade);

// A partir daqui, exige login
router.post('/', auth, reservaController.criar); // cliente: nasce pendente; admin: nasce confirmada
router.get('/', auth, reservaController.listar); // admin ve todas, cliente ve so as proprias (logica no controller)
router.patch('/:id/confirmar', auth, isAdmin, reservaController.confirmar); // so admin confirma reserva pendente
router.patch('/:id/cancelar', auth, reservaController.cancelar); // dono da reserva ou admin cancela (admin: recusar)
router.patch('/:id/pagamento', auth, isAdmin, reservaController.atualizarPagamento); // so admin marca pagamento

// Aviso de novas reservas (sino no topo das telas do admin): so o admin usa
router.get('/nao-visualizadas/contagem', auth, isAdmin, reservaController.contarNaoVisualizadas);
router.get('/nao-visualizadas', auth, isAdmin, reservaController.listarNaoVisualizadas);
router.patch('/marcar-visualizadas', auth, isAdmin, reservaController.marcarVisualizadas);

module.exports = router; // exporta o roteador
