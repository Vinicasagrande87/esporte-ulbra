// Controller de eventos (admin): quadras e estadio reservados pela Ulbra, fora da locacao
const db = require('../db');
const eventoService = require('../services/eventoService');

// GET /eventos?todos=1 - eventos que ainda nao terminaram (todos=1 inclui os passados)
async function listar(req, res, next) {
  try {
    return res.json(await eventoService.listar(db, { incluirPassados: req.query.todos === '1' }));
  } catch (erro) {
    return next(erro);
  }
}

// POST /eventos - { nome, descricao, data_inicio, data_fim, dia_todo, hora_inicio, hora_fim, quadra_ids, estadio }
async function criar(req, res, next) {
  try {
    return res.status(201).json(await eventoService.criarEvento(db, req.body, req.usuario));
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /eventos/:id - remove o evento e libera os horarios
async function remover(req, res, next) {
  try {
    await eventoService.remover(db, req.params.id, req.usuario);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, criar, remover };
