// Controller da agenda de reservas avulsas
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio
const reservaService = require('../services/reservaService'); // regras de negocio da agenda

// GET /reservas - admin ve todas (com filtros opcionais); cliente ve so as proprias
async function listar(req, res, next) {
  try {
    const { quadra_id, data } = req.query; // filtros opcionais vindos na URL

    let consulta = db('reservas').select('reservas.*'); // consulta base

    if (req.usuario.role !== 'admin') {
      consulta = consulta.where('usuario_id', req.usuario.id); // cliente so ve as proprias reservas
    }
    if (quadra_id) {
      consulta = consulta.andWhere('quadra_id', quadra_id); // filtro por quadra, se informado
    }
    if (data) {
      consulta = consulta.andWhere('data', data); // filtro por data, se informado
    }

    const reservas = await consulta.orderBy(['data', 'hora_inicio']); // ordena pela agenda cronologica
    return res.json(reservas);
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/disponibilidade?quadra_id=&data= - mostra os horarios ja ocupados de uma quadra num dia
// (usado pelo calendario do front para pintar livre x ocupado, tanto para admin quanto cliente)
async function disponibilidade(req, res, next) {
  try {
    const { quadra_id, data } = req.query; // parametros obrigatorios para essa consulta

    if (!quadra_id || !data) {
      throw new AppError('quadra_id e data sao obrigatorios', 400);
    }

    const ocupados = await db('reservas') // busca as reservas nao canceladas daquele dia/quadra
      .where({ quadra_id, data })
      .andWhere('status', '!=', 'cancelada')
      .orderBy('hora_inicio');

    const manutencao = await db('manutencoes') // verifica se o dia esta bloqueado por manutencao
      .where({ quadra_id })
      .andWhere('data_inicio', '<=', data)
      .andWhere('data_fim', '>=', data)
      .first();

    return res.json({ ocupados, emManutencao: Boolean(manutencao) }); // devolve os dois dados juntos
  } catch (erro) {
    return next(erro);
  }
}

// POST /reservas - cria uma reserva avulsa. Nao exige login: quem nao esta logado informa
// nome/telefone/email/endereco no corpo da requisicao (regra de negocio 8).
async function criar(req, res, next) {
  try {
    const { quadra_id, data, hora_inicio, hora_fim } = req.body; // dados enviados pelo formulario

    if (!quadra_id || !data || !hora_inicio || !hora_fim) {
      throw new AppError('quadra_id, data, hora_inicio e hora_fim sao obrigatorios', 400);
    }

    let usuarioId = null;
    let visitante = null;

    if (req.usuario) {
      // Admin pode criar reserva em nome de outro usuario (ex: atendimento por telefone);
      // cliente logado so pode criar reserva para si mesmo
      usuarioId = req.usuario.role === 'admin' && req.body.usuario_id ? req.body.usuario_id : req.usuario.id;
    } else {
      // Visitante sem login: usa os dados de contato informados no formulario
      const { nome, telefone, email, endereco } = req.body;
      visitante = { nome, telefone, email, endereco };
    }

    const reserva = await reservaService.criarReserva(db, {
      quadraId: quadra_id,
      usuarioId,
      visitante,
      data,
      horaInicio: hora_inicio,
      horaFim: hora_fim,
    });

    return res.status(201).json(reserva);
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/nao-visualizadas/contagem - quantas reservas ativas o admin ainda nao viu
// (usado pelo sino de aviso no topo das telas do admin)
async function contarNaoVisualizadas(req, res, next) {
  try {
    const { count } = await db('reservas')
      .where('visualizada_admin', false)
      .andWhere('status', '!=', 'cancelada')
      .count('id as count')
      .first();

    return res.json({ total: Number(count) });
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/nao-visualizadas - detalhe das reservas novas (dia, horario, quadra, nome/contato de
// quem reservou), usado pelo painel que abre ao clicar no sino
async function listarNaoVisualizadas(req, res, next) {
  try {
    const reservas = await db('reservas')
      .leftJoin('quadras', 'quadras.id', 'reservas.quadra_id')
      .leftJoin('usuarios', 'usuarios.id', 'reservas.usuario_id')
      .where('reservas.visualizada_admin', false)
      .andWhere('reservas.status', '!=', 'cancelada')
      .select(
        'reservas.id',
        'reservas.data',
        'reservas.hora_inicio',
        'reservas.hora_fim',
        'quadras.nome as quadra_nome',
        // quem reservou logado usa o nome/telefone da conta; visitante sem login usa os dados informados na hora
        db.raw('coalesce(usuarios.nome, reservas.nome_visitante) as nome'),
        db.raw('coalesce(usuarios.telefone, reservas.telefone_visitante) as telefone')
      )
      .orderBy('reservas.created_at', 'desc'); // mais recentes primeiro

    return res.json(reservas);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/marcar-visualizadas - admin abriu a Agenda Geral, entao zera o aviso
async function marcarVisualizadas(req, res, next) {
  try {
    await db('reservas').where('visualizada_admin', false).update({ visualizada_admin: true });
    return res.json({ ok: true });
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/cancelar - cancela uma reserva (dono ou admin)
async function cancelar(req, res, next) {
  try {
    const reserva = await reservaService.cancelarReserva(db, req.params.id, req.usuario); // aplica a regra de quem pode cancelar
    return res.json(reserva);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/pagamento - admin marca uma reserva como paga/pendente
async function atualizarPagamento(req, res, next) {
  try {
    const { status_pagamento, forma_pagamento } = req.body; // novo status informado pelo admin

    if (!['pendente', 'pago'].includes(status_pagamento)) {
      throw new AppError('status_pagamento deve ser "pendente" ou "pago"', 400);
    }

    const reserva = await db('reservas').where({ id: req.params.id }).first(); // confirma que existe
    if (!reserva) {
      throw new AppError('Reserva nao encontrada', 404);
    }

    await db('reservas').where({ id: req.params.id }).update({ status_pagamento, forma_pagamento }); // atualiza
    const reservaAtualizada = await db('reservas').where({ id: req.params.id }).first(); // recarrega
    return res.json(reservaAtualizada);
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = {
  listar,
  disponibilidade,
  criar,
  cancelar,
  atualizarPagamento,
  contarNaoVisualizadas,
  listarNaoVisualizadas,
  marcarVisualizadas,
};
