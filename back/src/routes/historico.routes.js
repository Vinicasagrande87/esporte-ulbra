// Rotas do historico de alteracoes: so o admin consulta
const express = require('express');
const db = require('../db');
const auth = require('../middlewares/auth');
const isAdmin = require('../middlewares/isAdmin');

const router = express.Router();

router.use(auth, isAdmin);

// GET /historico?pagina=1&busca=texto - 50 registros por pagina, mais recentes primeiro
router.get('/', async (req, res, next) => {
  try {
    const pagina = Math.max(1, Number(req.query.pagina) || 1);
    let consulta = db('historico');
    if (req.query.busca) {
      const termo = `%${String(req.query.busca).toLowerCase()}%`;
      consulta = consulta.where((q) =>
        q.whereRaw('lower(descricao) like ?', [termo]).orWhereRaw("lower(coalesce(usuario_nome, '')) like ?", [termo])
      );
    }
    const registros = await consulta
      .orderBy('created_at', 'desc')
      .orderBy('id', 'desc')
      .limit(50)
      .offset((pagina - 1) * 50);
    return res.json(registros);
  } catch (erro) {
    return next(erro);
  }
});

module.exports = router;
