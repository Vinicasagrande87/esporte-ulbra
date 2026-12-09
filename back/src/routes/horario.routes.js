// Rotas do horario de funcionamento: so o admin altera
const express = require('express');
const horarioController = require('../controllers/horarioController');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin);

router.get('/', horarioController.listar);
router.get('/excecoes', horarioController.listarExcecoes);
router.post('/excecoes', horarioController.criarExcecao);
router.delete('/excecoes/:id', horarioController.removerExcecao);
router.put('/:quadraId', horarioController.salvarSemana);

module.exports = router;
