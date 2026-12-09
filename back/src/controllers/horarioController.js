// Controller do horario de funcionamento (admin): horario semanal por quadra e excecoes por data
const db = require('../db');
const AppError = require('../utils/AppError');
const dataHora = require('../utils/dataHora');
const horarioService = require('../services/horarioService');
const historicoService = require('../services/historicoService');

const NOMES_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];

// GET /horarios?quadra_id= - horario semanal (de uma quadra ou de todas)
async function listar(req, res, next) {
  try {
    let consulta = db('horarios_funcionamento');
    if (req.query.quadra_id) {
      consulta = consulta.where({ quadra_id: req.query.quadra_id });
    }
    return res.json(await consulta.orderBy(['quadra_id', 'dia_semana']));
  } catch (erro) {
    return next(erro);
  }
}

// PUT /horarios/:quadraId - substitui o horario semanal da quadra (ou de todas, com aplicar_todas)
// body: { dias: [{ dia_semana, aberto, hora_abertura, hora_fechamento }], aplicar_todas?: boolean }
async function salvarSemana(req, res, next) {
  try {
    const { dias, aplicar_todas } = req.body;
    horarioService.validarDiasSemana(dias);

    const quadra = await db('quadras').where({ id: req.params.quadraId }).first();
    if (!quadra) {
      throw new AppError('Quadra não encontrada', 404);
    }
    const quadras = aplicar_todas ? await db('quadras').select('id', 'nome') : [quadra];

    await db.transaction(async (trx) => {
      for (const q of quadras) {
        await trx('horarios_funcionamento').where({ quadra_id: q.id }).del();
        const linhas = dias
          .filter((d) => d.aberto)
          .map((d) => ({ quadra_id: q.id, dia_semana: d.dia_semana, hora_abertura: d.hora_abertura, hora_fechamento: d.hora_fechamento }));
        if (linhas.length) {
          await trx('horarios_funcionamento').insert(linhas);
        }
      }
      const resumo = dias
        .slice()
        .sort((a, b) => a.dia_semana - b.dia_semana)
        .map((d) => `${NOMES_DIAS[d.dia_semana]} ${d.aberto ? `${d.hora_abertura}-${d.hora_fechamento}` : 'fechado'}`)
        .join(', ');
      await historicoService.registrar(
        trx,
        req.usuario,
        'horario.alterado',
        `Alterou o horario de ${aplicar_todas ? 'todas as quadras' : quadra.nome}: ${resumo}`
      );
    });

    return res.json(await db('horarios_funcionamento').where({ quadra_id: quadra.id }).orderBy('dia_semana'));
  } catch (erro) {
    return next(erro);
  }
}

// GET /horarios/excecoes?a_partir=YYYY-MM-DD - excecoes por data (padrao: de hoje em diante)
async function listarExcecoes(req, res, next) {
  try {
    const aPartir = req.query.a_partir || dataHora.hoje();
    const excecoes = await db('excecoes_horario')
      .leftJoin('quadras', 'quadras.id', 'excecoes_horario.quadra_id')
      .where('excecoes_horario.data', '>=', aPartir)
      .select('excecoes_horario.*', 'quadras.nome as nome_quadra')
      .orderBy('excecoes_horario.data');
    return res.json(excecoes);
  } catch (erro) {
    return next(erro);
  }
}

// POST /horarios/excecoes - fecha um dia ou muda o horario so naquele dia
// body: { data, quadra_id (null = todas), fechado, hora_abertura?, hora_fechamento?, motivo? }
async function criarExcecao(req, res, next) {
  try {
    const { data, quadra_id, fechado, hora_abertura, hora_fechamento, motivo } = req.body;
    dataHora.validarData(data);
    if (!fechado) {
      dataHora.validarHora(hora_abertura, 'hora_abertura');
      dataHora.validarHora(hora_fechamento, 'hora_fechamento', { permitirMeiaNoite: true });
      if (hora_abertura >= hora_fechamento) {
        throw new AppError('A abertura deve ser antes do fechamento', 400);
      }
    }

    let nomeQuadra = 'todas as quadras';
    if (quadra_id) {
      const quadra = await db('quadras').where({ id: quadra_id }).first();
      if (!quadra) {
        throw new AppError('Quadra não encontrada', 404);
      }
      nomeQuadra = quadra.nome;
    }

    // Uma excecao por data/quadra: a nova substitui a anterior
    let existente = db('excecoes_horario').where({ data });
    existente = quadra_id ? existente.where({ quadra_id }) : existente.whereNull('quadra_id');
    await existente.del();

    const [{ id }] = await db('excecoes_horario')
      .insert({
        data,
        quadra_id: quadra_id || null,
        fechado: Boolean(fechado),
        hora_abertura: fechado ? null : hora_abertura,
        hora_fechamento: fechado ? null : hora_fechamento,
        motivo: motivo ? String(motivo).slice(0, 100) : null,
      })
      .returning('id');

    const dataBr = data.split('-').reverse().join('/');
    await historicoService.registrar(
      db,
      req.usuario,
      'horario.excecao',
      `${fechado ? 'Fechou' : `Mudou o horario (${hora_abertura}-${hora_fechamento}) de`} ${nomeQuadra} em ${dataBr}${motivo ? ` (${motivo})` : ''}`
    );
    return res.status(201).json(await db('excecoes_horario').where({ id }).first());
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /horarios/excecoes/:id - volta a valer o horario semanal naquela data
async function removerExcecao(req, res, next) {
  try {
    const excecao = await db('excecoes_horario').where({ id: req.params.id }).first();
    if (!excecao) {
      throw new AppError('Exceção não encontrada', 404);
    }
    await db('excecoes_horario').where({ id: excecao.id }).del();
    await historicoService.registrar(
      db,
      req.usuario,
      'horario.excecao_removida',
      `Removeu a excecao de horario de ${excecao.data.split('-').reverse().join('/')}`
    );
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, salvarSemana, listarExcecoes, criarExcecao, removerExcecao };
