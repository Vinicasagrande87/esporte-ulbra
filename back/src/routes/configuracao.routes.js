// Rotas da configuracao do estabelecimento (% do sinal, chave Pix, WhatsApp, expiracao de pendentes)
const express = require('express'); // framework de rotas HTTP
const configuracaoController = require('../controllers/configuracaoController');
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router();

router.get('/', configuracaoController.obter); // publica: o cliente ve quanto e para onde pagar o sinal
router.put('/', auth, isAdmin, configuracaoController.atualizar); // so admin altera

module.exports = router;
