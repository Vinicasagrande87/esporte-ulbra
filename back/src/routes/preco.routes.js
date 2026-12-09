// Rotas das faixas de preco: so o admin altera
const express = require('express');
const precoController = require('../controllers/precoController');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin);

router.get('/', precoController.listar);
router.post('/', precoController.criar);
router.delete('/:id', precoController.remover);

module.exports = router;
