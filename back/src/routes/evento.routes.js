// Rotas de eventos: acesso restrito ao admin
const express = require('express');
const eventoController = require('../controllers/eventoController');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin);

router.get('/', eventoController.listar);
router.post('/', eventoController.criar);
router.delete('/:id', eventoController.remover);

module.exports = router;
