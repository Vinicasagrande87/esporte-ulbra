// Rotas de manutencao: acesso restrito ao admin
const express = require('express'); // framework de rotas HTTP
const manutencaoController = require('../controllers/manutencaoController'); // logica de manutencoes
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router(); // roteador isolado deste recurso

router.use(auth, isAdmin); // toda rota de manutencao exige login E ser admin

router.get('/', manutencaoController.listar); // lista manutencoes
router.post('/', manutencaoController.criar); // agenda uma manutencao
router.put('/:id', manutencaoController.atualizar); // edita uma manutencao (ex: lancar custo final)
router.delete('/:id', manutencaoController.remover); // remove uma manutencao cadastrada por engano

module.exports = router; // exporta o roteador
