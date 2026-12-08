// Rotas de funcionarios (custo fixo mensal): acesso restrito ao admin
const express = require('express');
const funcionarioController = require('../controllers/funcionarioController');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin); // toda rota de funcionario exige login E ser admin

router.get('/', funcionarioController.listar);
router.post('/', funcionarioController.criar);
router.put('/:id', funcionarioController.atualizar);
router.delete('/:id', funcionarioController.desativar);

module.exports = router;
