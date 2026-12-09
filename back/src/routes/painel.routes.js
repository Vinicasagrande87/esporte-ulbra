// Painel inicial da area da equipe. Todos veem as reservas pendentes e as de hoje; so o admin
// recebe tambem os numeros financeiros do mes.
const express = require('express');
const db = require('../db');
const auth = require('../middlewares/auth');
const isEquipe = require('../middlewares/isEquipe');
const dataHora = require('../utils/dataHora');
const reservaService = require('../services/reservaService');
const relatorioController = require('../controllers/relatorioController');

const router = express.Router();

router.use(auth, isEquipe);

router.get('/', async (req, res, next) => {
  try {
    await reservaService.expirarPendentes(db);
    const hoje = dataHora.hoje();

    const pendentes = await reservaService
      .consultaDetalhada(db)
      .where('reservas.status', 'pendente')
      .andWhere('reservas.data', '>=', hoje)
      .orderBy([{ column: 'reservas.data' }, { column: 'reservas.hora_inicio' }]);

    const reservasHoje = await reservaService
      .consultaDetalhada(db)
      .where('reservas.data', hoje)
      .andWhere('reservas.status', '!=', 'cancelada')
      .orderBy('reservas.hora_inicio');

    const painel = { hoje, pendentes, reservas_hoje: reservasHoje };

    if (req.usuario.role === 'admin') {
      const mes = hoje.slice(0, 7);
      const [ano, numeroMes] = mes.split('-').map(Number);
      const ultimoDia = new Date(Date.UTC(ano, numeroMes, 0)).getUTCDate();
      painel.mes = await relatorioController.calcularResumo(`${mes}-01`, `${mes}-${String(ultimoDia).padStart(2, '0')}`);
    }

    return res.json(painel);
  } catch (erro) {
    return next(erro);
  }
});

module.exports = router;
