// Controller da agenda de reservas: rotas publicas (o cliente ve horarios/valores e pede reserva com
// nome e telefone) e rotas da equipe (agenda completa, confirmar, cancelar, editar, mensalistas)
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio
const dataHora = require('../utils/dataHora');
const reservaService = require('../services/reservaService'); // regras de negocio da agenda

// Campos de uma reserva que o cliente avulso pode ver pelo link dela (sem dados internos da equipe)
function reservaParaCliente(reserva) {
  return {
    codigo: reserva.codigo,
    nome_quadra: reserva.nome_quadra,
    tipo_esporte: reserva.tipo_esporte,
    nome_cliente: reserva.nome_cliente,
    data: reserva.data,
    hora_inicio: reserva.hora_inicio,
    hora_fim: reserva.hora_fim,
    status: reserva.status,
    motivo_cancelamento: reserva.motivo_cancelamento,
    valor_cobrado: Number(reserva.valor_cobrado),
    valor_sinal: Number(reserva.valor_sinal),
  };
}

// ---------------------------------------------------------------- PUBLICAS

// GET /reservas/disponibilidade?quadra_id=&data= - grade de horarios de 1h do dia, com valor e se
// esta livre. Visitante nao recebe dados de quem reservou; a equipe (com token) recebe tudo.
async function disponibilidade(req, res, next) {
  try {
    const { quadra_id, data } = req.query;
    if (!quadra_id || !data) {
      throw new AppError('quadra_id e data são obrigatórios', 400);
    }
    dataHora.validarData(data);

    const quadra = await db('quadras').where({ id: quadra_id }).first();
    if (!quadra) {
      throw new AppError('Quadra não encontrada', 404);
    }

    await reservaService.expirarPendentes(db);
    const grade = await reservaService.gradeDoDia(db, quadra, data);
    const ehEquipe = Boolean(req.usuario);

    return res.json({
      aberto: grade.aberto,
      abertura: grade.abertura,
      fechamento: grade.fechamento,
      motivo: grade.motivo,
      emManutencao: grade.emManutencao,
      slots: grade.slots.map((slot) => ({
        hora_inicio: slot.hora_inicio,
        hora_fim: slot.hora_fim,
        valor: slot.valor,
        passado: slot.passado,
        livre: !slot.reserva && !slot.evento && !slot.passado && grade.aberto,
        status: slot.evento ? 'evento' : slot.reserva?.status ?? null, // "pendente" | "confirmada" | "evento" | null
        reserva: ehEquipe ? slot.reserva : undefined,
      })),
    });
  } catch (erro) {
    return next(erro);
  }
}

// POST /reservas/publica - cliente avulso pede uma reserva informando nome completo e telefone.
// Nasce pendente; a resposta traz o codigo do link de acompanhamento.
async function criarPublica(req, res, next) {
  try {
    const { quadra_id, data, hora_inicio, hora_fim, nome, telefone } = req.body;
    if (!quadra_id || !data || !hora_inicio || !hora_fim) {
      throw new AppError('quadra_id, data, hora_inicio e hora_fim são obrigatórios', 400);
    }

    await reservaService.expirarPendentes(db); // libera horarios de pendentes vencidas antes de checar conflito
    const reserva = await reservaService.criarReserva(db, {
      quadraId: quadra_id,
      data,
      horaInicio: hora_inicio,
      horaFim: hora_fim,
      nome,
      telefone,
    });
    return res.status(201).json(reservaParaCliente(reserva));
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/publica/:codigo - cliente acompanha a propria reserva pelo link
async function buscarPublica(req, res, next) {
  try {
    await reservaService.expirarPendentes(db);
    const reserva = await reservaService.consultaDetalhada(db).where('reservas.codigo', req.params.codigo).first();
    if (!reserva) {
      throw new AppError('Reserva não encontrada', 404);
    }
    return res.json(reservaParaCliente(reserva));
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/publica/:codigo/cancelar - cliente desiste de uma reserva ainda pendente
async function cancelarPublica(req, res, next) {
  try {
    const reserva = await reservaService.cancelarPorCodigo(db, req.params.codigo);
    return res.json(reservaParaCliente(reserva));
  } catch (erro) {
    return next(erro);
  }
}

// ---------------------------------------------------------------- EQUIPE

// GET /reservas - lista com filtros: data_inicio, data_fim, data, status, quadra_id, mensalista_id
async function listar(req, res, next) {
  try {
    await reservaService.expirarPendentes(db);
    const { data, data_inicio, data_fim, status, quadra_id, mensalista_id } = req.query;

    let consulta = reservaService.consultaDetalhada(db);
    if (data) consulta = consulta.where('reservas.data', data);
    if (data_inicio) consulta = consulta.where('reservas.data', '>=', data_inicio);
    if (data_fim) consulta = consulta.where('reservas.data', '<=', data_fim);
    if (status) consulta = consulta.where('reservas.status', status);
    if (quadra_id) consulta = consulta.where('reservas.quadra_id', quadra_id);
    if (mensalista_id) consulta = consulta.where('reservas.mensalista_id', mensalista_id);

    const reservas = await consulta.orderBy([{ column: 'reservas.data' }, { column: 'reservas.hora_inicio' }]).limit(1000);
    return res.json(reservas);
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/agenda?data= - agenda em grade do dia: todas as quadras ativas, com o horario de
// funcionamento, os horarios de 1h (valor e reserva de cada um) e as reservas completas
async function agenda(req, res, next) {
  try {
    const { data } = req.query;
    dataHora.validarData(data);

    await reservaService.expirarPendentes(db);
    const quadras = await db('quadras').where({ ativa: true }).orderBy('nome');
    const colunas = [];
    for (const quadra of quadras) {
      const grade = await reservaService.gradeDoDia(db, quadra, data);
      colunas.push({
        quadra: { id: quadra.id, nome: quadra.nome, tipo_esporte: quadra.tipo_esporte },
        aberto: grade.aberto,
        abertura: grade.abertura,
        fechamento: grade.fechamento,
        motivo: grade.motivo,
        slots: grade.slots,
        reservas: grade.reservas,
      });
    }
    return res.json({ data, colunas });
  } catch (erro) {
    return next(erro);
  }
}

// POST /reservas - equipe lanca uma reserva (ja confirmada): avulso (nome/telefone) ou mensalista
async function criar(req, res, next) {
  try {
    const { quadra_id, data, hora_inicio, hora_fim, nome, telefone, mensalista_id, valor_cobrado, observacao } = req.body;
    if (!quadra_id || !data || !hora_inicio || !hora_fim) {
      throw new AppError('quadra_id, data, hora_inicio e hora_fim são obrigatórios', 400);
    }

    const reserva = await reservaService.criarReserva(
      db,
      {
        quadraId: quadra_id,
        data,
        horaInicio: hora_inicio,
        horaFim: hora_fim,
        nome,
        telefone,
        mensalistaId: mensalista_id || null,
        valorCobrado: valor_cobrado,
        observacao,
      },
      req.usuario
    );
    return res.status(201).json(reserva);
  } catch (erro) {
    return next(erro);
  }
}

// POST /reservas/lote - equipe reserva varias datas de uma vez para um mensalista
async function criarLote(req, res, next) {
  try {
    const { mensalista_id, quadra_id, hora_inicio, hora_fim, datas, valor_cobrado } = req.body;
    if (!mensalista_id || !quadra_id || !hora_inicio || !hora_fim) {
      throw new AppError('mensalista_id, quadra_id, hora_inicio e hora_fim são obrigatórios', 400);
    }

    const resultado = await reservaService.criarLoteMensalista(
      db,
      { mensalistaId: mensalista_id, quadraId: quadra_id, horaInicio: hora_inicio, horaFim: hora_fim, datas, valorCobrado: valor_cobrado },
      req.usuario
    );
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id - equipe edita quadra/data/horario, valor ou observacao
async function atualizar(req, res, next) {
  try {
    const { quadra_id, data, hora_inicio, hora_fim, valor_cobrado, observacao } = req.body;
    const reserva = await reservaService.atualizarReserva(
      db,
      req.params.id,
      { quadra_id, data, hora_inicio, hora_fim, valor_cobrado, observacao },
      req.usuario
    );
    return res.json(reserva);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/confirmar - equipe confirma uma reserva pendente (ex: apos receber o sinal)
async function confirmar(req, res, next) {
  try {
    return res.json(await reservaService.confirmarReserva(db, req.params.id, req.usuario));
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/cancelar - equipe cancela (ou recusa, se pendente) uma reserva
async function cancelar(req, res, next) {
  try {
    return res.json(await reservaService.cancelarReserva(db, req.params.id, req.usuario, req.body?.motivo));
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/pagamento - equipe marca uma reserva como paga/pendente
async function atualizarPagamento(req, res, next) {
  try {
    return res.json(await reservaService.atualizarPagamento(db, req.params.id, req.body, req.usuario));
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/nao-visualizadas/contagem - quantas reservas novas do site a equipe ainda nao viu
async function contarNaoVisualizadas(req, res, next) {
  try {
    await reservaService.expirarPendentes(db);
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

// GET /reservas/nao-visualizadas - detalhe das reservas novas (painel do sino)
async function listarNaoVisualizadas(req, res, next) {
  try {
    const reservas = await reservaService
      .consultaDetalhada(db)
      .where('reservas.visualizada_admin', false)
      .andWhere('reservas.status', '!=', 'cancelada')
      .orderBy('reservas.created_at', 'desc');
    return res.json(reservas);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/marcar-visualizadas - a equipe abriu a agenda, entao zera o aviso
async function marcarVisualizadas(req, res, next) {
  try {
    await db('reservas').where('visualizada_admin', false).update({ visualizada_admin: true });
    return res.json({ ok: true });
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  disponibilidade,
  criarPublica,
  buscarPublica,
  cancelarPublica,
  listar,
  agenda,
  criar,
  criarLote,
  atualizar,
  confirmar,
  cancelar,
  atualizarPagamento,
  contarNaoVisualizadas,
  listarNaoVisualizadas,
  marcarVisualizadas,
};
