// Rotas de autenticacao da equipe (nao ha cadastro publico: contas sao criadas pelo admin)
const express = require('express'); // framework de rotas HTTP
const authController = require('../controllers/authController'); // logica de login
const auth = require('../middlewares/auth'); // exige token valido

const router = express.Router();

router.post('/login', authController.login); // admin/funcionario entra
router.get('/eu', auth, authController.eu); // dados do usuario logado
router.patch('/senha', auth, authController.trocarSenha); // troca a propria senha

module.exports = router;
