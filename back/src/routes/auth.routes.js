// Rotas publicas de autenticacao (nao exigem token)
const express = require('express'); // framework de rotas HTTP
const authController = require('../controllers/authController'); // logica de cadastro/login

const router = express.Router(); // cria um roteador isolado para montar no app principal

router.post('/registrar', authController.registrar); // cria um novo usuario cliente
router.post('/login', authController.login); // autentica um usuario existente

module.exports = router; // exporta o roteador
