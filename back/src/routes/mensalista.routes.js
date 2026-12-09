// Rotas de mensalistas: a equipe toda (admin e funcionarios) cadastra e reserva para eles
const express = require('express');
const mensalistaController = require('../controllers/mensalistaController');
const auth = require('../middlewares/auth');
const isEquipe = require('../middlewares/isEquipe');

const router = express.Router();

router.use(auth, isEquipe);

router.get('/', mensalistaController.listar); // ?mes=YYYY-MM traz o resumo financeiro do mes
router.post('/', mensalistaController.criar);
router.put('/:id', mensalistaController.atualizar);

module.exports = router;
