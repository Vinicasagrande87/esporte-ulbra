// Rotas de despesas operacionais: acesso restrito ao admin
const express = require('express'); // framework de rotas HTTP
const despesaController = require('../controllers/despesaController'); // logica de despesas
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin
const uploadComprovante = require('../middlewares/uploadComprovante'); // le o arquivo anexado (PDF/foto)

const router = express.Router(); // roteador isolado deste recurso

router.use(auth, isAdmin); // toda rota de despesa exige login E ser admin

router.get('/', despesaController.listar); // lista despesas (com filtros)
router.post('/', uploadComprovante, despesaController.criar); // lanca uma nova despesa, com comprovante opcional
router.put('/:id', uploadComprovante, despesaController.atualizar); // edita uma despesa, podendo trocar o comprovante
router.delete('/:id', despesaController.remover); // remove uma despesa

module.exports = router; // exporta o roteador
