// Rotas de reservas recorrentes (horario fixo semanal)
const express = require('express'); // framework de rotas HTTP
const recorrenciaController = require('../controllers/recorrenciaController'); // logica de recorrencias
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

router.use(auth); // toda rota de recorrencia exige login

router.get('/', recorrenciaController.listar); // admin ve todas, cliente ve so as proprias
router.post('/', recorrenciaController.criar); // cria a recorrencia e gera as ocorrencias futuras
router.patch('/:id/cancelar', recorrenciaController.cancelar); // encerra a serie inteira (dono ou admin)
router.patch('/:id/confirmar', isAdmin, recorrenciaController.confirmar); // admin confirma as ocorrencias pendentes

module.exports = router; // exporta o roteador
