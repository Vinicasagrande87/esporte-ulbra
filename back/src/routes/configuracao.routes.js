// Rotas da configuracao do estabelecimento (% do sinal antecipado e chave Pix)
const express = require('express'); // framework de rotas HTTP
const configuracaoController = require('../controllers/configuracaoController');
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router();

router.get('/', auth, configuracaoController.obter); // cliente le para saber quanto e para onde pagar
router.put('/', auth, isAdmin, configuracaoController.atualizar); // so admin altera

module.exports = router;
