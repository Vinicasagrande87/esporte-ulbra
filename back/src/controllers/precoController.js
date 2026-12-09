// Controller das faixas de preco (admin): valor/hora diferente por quadra, dia da semana e horario.
// Fora das faixas vale o valor_hora da quadra. Mudar precos nao altera reservas ja feitas.
const db = require('../db');
const AppError = require('../utils/AppError');
const dataHora = require('../utils/dataHora');
const historicoService = require('../services/historicoService');

const NOMES_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

// GET /precos?quadra_id= - faixas cadastradas
async function listar(req, res, next) {
  try {
    let consulta = db('faixas_preco');
    if (req.query.quadra_id) {
      consulta = consulta.where({ quadra_id: req.query.quadra_id });
    }
    return res.json(await consulta.orderBy(['quadra_id', 'dia_semana', 'hora_inicio']));
  } catch (erro) {
    return next(erro);
  }
}

// POST /precos - cria a mesma faixa para varios dias de uma vez
// body: { quadra_id, dias_semana: [1,2,3,4,5], hora_inicio, hora_fim, valor_hora, aplicar_todas? }
async function criar(req, res, next) {
  try {
    const { quadra_id, dias_semana, hora_inicio, hora_fim, valor_hora, aplicar_todas } = req.body;

    if (!Array.isArray(dias_semana) || !dias_semana.length || dias_semana.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
      throw new AppError('Escolha pelo menos um dia da semana', 400);
    }
    dataHora.validarHora(hora_inicio, 'hora_inicio');
    dataHora.validarHora(hora_fim, 'hora_fim', { permitirMeiaNoite: true });
    if (hora_inicio >= hora_fim) {
      throw new AppError('O inicio da faixa deve ser antes do fim', 400);
    }
    const valor = Number(valor_hora);
    if (Number.isNaN(valor) || valor < 0) {
      throw new AppError('valor_hora deve ser um numero maior ou igual a zero', 400);
    }

    const quadra = await db('quadras').where({ id: quadra_id }).first();
    if (!quadra) {
      throw new AppError('Quadra nao encontrada', 404);
    }
    const quadras = aplicar_todas ? await db('quadras').select('id') : [quadra];

    // Nao deixa duas faixas se sobreporem no mesmo dia: o preco ficaria ambiguo
    const conflito = await db('faixas_preco')
      .whereIn('quadra_id', quadras.map((q) => q.id))
      .whereIn('dia_semana', dias_semana)
      .andWhere('hora_inicio', '<', hora_fim)
      .andWhere('hora_fim', '>', hora_inicio)
      .first();
    if (conflito) {
      throw new AppError('Ja existe uma faixa de preco nesse horario para algum dos dias escolhidos. Remova-a antes.', 409);
    }

    const linhas = [];
    for (const q of quadras) {
      for (const dia of [...new Set(dias_semana)]) {
        linhas.push({ quadra_id: q.id, dia_semana: dia, hora_inicio, hora_fim, valor_hora: valor });
      }
    }
    await db('faixas_preco').insert(linhas);

    const dias = [...new Set(dias_semana)].sort().map((d) => NOMES_DIAS[d]).join(', ');
    await historicoService.registrar(
      db,
      req.usuario,
      'preco.faixa_criada',
      `Criou faixa de preco em ${aplicar_todas ? 'todas as quadras' : quadra.nome}: ${dias} ${hora_inicio}-${hora_fim} = R$ ${valor.toFixed(2)}/h`
    );
    return res.status(201).json(await db('faixas_preco').where({ quadra_id: quadra.id }).orderBy(['dia_semana', 'hora_inicio']));
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /precos/:id
async function remover(req, res, next) {
  try {
    const faixa = await db('faixas_preco')
      .join('quadras', 'quadras.id', 'faixas_preco.quadra_id')
      .where('faixas_preco.id', req.params.id)
      .select('faixas_preco.*', 'quadras.nome as nome_quadra')
      .first();
    if (!faixa) {
      throw new AppError('Faixa de preco nao encontrada', 404);
    }
    await db('faixas_preco').where({ id: faixa.id }).del();
    await historicoService.registrar(
      db,
      req.usuario,
      'preco.faixa_removida',
      `Removeu a faixa de preco de ${faixa.nome_quadra}: ${NOMES_DIAS[faixa.dia_semana]} ${faixa.hora_inicio}-${faixa.hora_fim} (R$ ${Number(faixa.valor_hora).toFixed(2)}/h)`
    );
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, criar, remover };
