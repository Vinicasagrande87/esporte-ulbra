// Rotas de reservas avulsas (a agenda). Disponibilidade e criar reserva sao publicas (a vitrine
// do site deixa reservar sem login, so pedindo dados de contato); listar/cancelar/pagamento
// exigem login.
const express = require('express'); // framework de rotas HTTP
const reservaController = require('../controllers/reservaController'); // logica da agenda
const auth = require('../middlewares/auth'); // exige token valido
const authOpcional = require('../middlewares/authOpcional'); // preenche req.usuario se vier token, mas nao exige
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

// Publicas: visitante sem login ve os horarios livres/ocupados e ja consegue reservar
router.get('/disponibilidade', reservaController.disponibilidade);
router.post('/', authOpcional, reservaController.criar); // sem login: pede nome/telefone/email/endereco (regra 8)

// A partir daqui, exige login (listar "minhas reservas", cancelar, marcar pagamento)
router.get('/', auth, reservaController.listar); // admin ve todas, cliente ve so as proprias (logica no controller)
router.patch('/:id/cancelar', auth, reservaController.cancelar); // dono da reserva ou admin cancela
router.patch('/:id/pagamento', auth, isAdmin, reservaController.atualizarPagamento); // so admin marca pagamento

// Aviso de novas reservas (sino no topo das telas do admin): so o admin usa
router.get('/nao-visualizadas/contagem', auth, isAdmin, reservaController.contarNaoVisualizadas);
router.get('/nao-visualizadas', auth, isAdmin, reservaController.listarNaoVisualizadas);
router.patch('/marcar-visualizadas', auth, isAdmin, reservaController.marcarVisualizadas);

module.exports = router; // exporta o roteador
