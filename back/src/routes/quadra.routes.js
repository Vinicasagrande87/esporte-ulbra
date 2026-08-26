// Rotas de quadras: leitura e publica (vitrine do site, antes do login), escrita restrita ao admin
const express = require('express'); // framework de rotas HTTP
const quadraController = require('../controllers/quadraController'); // logica de CRUD de quadras
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

// Publicas: qualquer visitante pode listar/ver quadras, mesmo sem estar logado
router.get('/', quadraController.listar);
router.get('/:id', quadraController.buscar);

// A partir daqui, exige login e papel de admin (criar/editar/desativar quadra)
router.post('/', auth, isAdmin, quadraController.criar);
router.put('/:id', auth, isAdmin, quadraController.atualizar);
router.delete('/:id', auth, isAdmin, quadraController.desativar);

module.exports = router; // exporta o roteador
