// Arquivo que junta todas as rotas da aplicacao em um so lugar
const express = require('express'); // framework de rotas HTTP

const authRoutes = require('./auth.routes'); // login da equipe
const painelRoutes = require('./painel.routes'); // painel inicial da area da equipe
const quadraRoutes = require('./quadra.routes'); // quadras (leitura publica)
const reservaRoutes = require('./reserva.routes'); // agenda (publica + equipe)
const mensalistaRoutes = require('./mensalista.routes'); // clientes fixos
const horarioRoutes = require('./horario.routes'); // horario de funcionamento e excecoes
const precoRoutes = require('./preco.routes'); // faixas de preco
const manutencaoRoutes = require('./manutencao.routes'); // manutencoes das quadras
const despesaRoutes = require('./despesa.routes'); // despesas operacionais (agua, luz...)
const funcionarioRoutes = require('./funcionario.routes'); // profissionais (folha mensal)
const relatorioRoutes = require('./relatorio.routes'); // relatorios para o PDF
const configuracaoRoutes = require('./configuracao.routes'); // sinal, Pix, WhatsApp, expiracao
const usuarioRoutes = require('./usuario.routes'); // logins da equipe
const historicoRoutes = require('./historico.routes'); // historico de alteracoes
const eventoRoutes = require('./evento.routes'); // eventos (quadras e estadio reservados pela Ulbra)

const router = express.Router(); // roteador principal da API

router.use('/auth', authRoutes);
router.use('/painel', painelRoutes);
router.use('/quadras', quadraRoutes);
router.use('/reservas', reservaRoutes);
router.use('/mensalistas', mensalistaRoutes);
router.use('/horarios', horarioRoutes);
router.use('/precos', precoRoutes);
router.use('/manutencoes', manutencaoRoutes);
router.use('/despesas', despesaRoutes);
router.use('/funcionarios', funcionarioRoutes);
router.use('/relatorios', relatorioRoutes);
router.use('/configuracao', configuracaoRoutes);
router.use('/usuarios', usuarioRoutes);
router.use('/historico', historicoRoutes);
router.use('/eventos', eventoRoutes);

module.exports = router; // exporta o roteador principal
