// Rotas da equipe (logins de admin e funcionarios): so o admin gerencia
const express = require('express');
const usuarioController = require('../controllers/usuarioController');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin);

router.get('/', usuarioController.listar);
router.post('/', usuarioController.criar);
router.patch('/:id', usuarioController.atualizar);

module.exports = router;
