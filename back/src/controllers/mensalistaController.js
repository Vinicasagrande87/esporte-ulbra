// Controller de mensalistas: clientes fixos cadastrados pela equipe uma unica vez. As datas do mes
// sao reservadas pela equipe (POST /reservas/lote), entao o mensalista nao precisa digitar nada.
const db = require('../db');
const AppError = require('../utils/AppError');
const reservaService = require('../services/reservaService');
const historicoService = require('../services/historicoService');

// Primeiro e ultimo dia de um mes "YYYY-MM"
function limitesDoMes(mes) {
  if (!/^\d{4}-\d{2}$/.test(mes || '')) {
    throw new AppError('mes deve estar no formato AAAA-MM', 400);
  }
  const [ano, numeroMes] = mes.split('-').map(Number);
  const ultimoDia = new Date(Date.UTC(ano, numeroMes, 0)).getUTCDate();
  return { inicio: `${mes}-01`, fim: `${mes}-${String(ultimoDia).padStart(2, '0')}` };
}

// GET /mensalistas?mes=YYYY-MM - lista com o resumo do mes (reservas, total devido e total pago)
async function listar(req, res, next) {
  try {
    const mensalistas = await db('mensalistas').orderBy([{ column: 'ativo', order: 'desc' }, { column: 'nome' }]);
    if (!req.query.mes) {
      return res.json(mensalistas);
    }

    const { inicio, fim } = limitesDoMes(req.query.mes);
    const totais = await db('reservas')
      .whereNotNull('mensalista_id')
      .andWhere('status', '!=', 'cancelada')
      .andWhere('data', '>=', inicio)
      .andWhere('data', '<=', fim)
      .select(
        'mensalista_id',
        db.raw('count(id) as reservas'),
        db.raw('sum(valor_cobrado) as total'),
        db.raw("sum(case when status_pagamento = 'pago' then valor_cobrado else 0 end) as pago")
      )
      .groupBy('mensalista_id');

    const porId = new Map(totais.map((t) => [Number(t.mensalista_id), t]));
    return res.json(
      mensalistas.map((m) => {
        const t = porId.get(m.id);
        const total = Number(t?.total ?? 0);
        const pago = Number(t?.pago ?? 0);
        return { ...m, reservas_mes: Number(t?.reservas ?? 0), total_mes: total, pago_mes: pago, a_receber_mes: Number((total - pago).toFixed(2)) };
      })
    );
  } catch (erro) {
    return next(erro);
  }
}

// Valida e normaliza os campos do cadastro
function dadosDoCorpo(body) {
  const nome = reservaService.validarNomeCompleto(body.nome);
  const telefone = reservaService.normalizarTelefone(body.telefone);
  const observacao = body.observacao ? String(body.observacao).slice(0, 500) : null;
  return { nome, telefone, observacao };
}

// POST /mensalistas
async function criar(req, res, next) {
  try {
    const dados = dadosDoCorpo(req.body);
    const [{ id }] = await db('mensalistas')
      .insert({ ...dados, estabelecimento_id: req.usuario.estabelecimento_id || 1 })
      .returning('id');
    await historicoService.registrar(db, req.usuario, 'mensalista.criado', `Cadastrou o mensalista ${dados.nome}`);
    return res.status(201).json(await db('mensalistas').where({ id }).first());
  } catch (erro) {
    return next(erro);
  }
}

// PUT /mensalistas/:id - edita dados e/ou ativa/desativa
async function atualizar(req, res, next) {
  try {
    const atual = await db('mensalistas').where({ id: req.params.id }).first();
    if (!atual) {
      throw new AppError('Mensalista não encontrado', 404);
    }

    const dados = dadosDoCorpo({
      nome: req.body.nome ?? atual.nome,
      telefone: req.body.telefone ?? atual.telefone,
      observacao: req.body.observacao !== undefined ? req.body.observacao : atual.observacao,
    });
    const ativo = req.body.ativo ?? atual.ativo;

    await db('mensalistas').where({ id: atual.id }).update({ ...dados, ativo, updated_at: db.fn.now() });
    const situacao = Boolean(ativo) !== Boolean(atual.ativo) ? (ativo ? ' (reativado)' : ' (desativado)') : '';
    await historicoService.registrar(db, req.usuario, 'mensalista.alterado', `Alterou o mensalista ${dados.nome}${situacao}`);
    return res.json(await db('mensalistas').where({ id: atual.id }).first());
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, criar, atualizar, limitesDoMes };
