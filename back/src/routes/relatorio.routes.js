// Rotas de relatorios: acesso restrito ao admin
const express = require('express'); // framework de rotas HTTP
const relatorioController = require('../controllers/relatorioController'); // logica dos relatorios
const auth = require('../middlewares/auth'); // exige token valido
const isAdmin = require('../middlewares/isAdmin'); // exige papel admin

const router = express.Router();

router.use(auth, isAdmin);

router.get('/completo', relatorioController.completo); // periodo + relatorios escolhidos (para o PDF)

module.exports = router;
