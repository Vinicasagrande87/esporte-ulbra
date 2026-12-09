// Controller da agenda de reservas avulsas
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio
const reservaService = require('../services/reservaService'); // regras de negocio da agenda

// GET /reservas - admin ve todas (com filtros opcionais); cliente ve so as proprias
// Filtros: quadra_id, data, status (ex: ?status=pendente para a fila de confirmacao do admin)
async function listar(req, res, next) {
  try {
    const { quadra_id, data, status } = req.query; // filtros opcionais vindos na URL

    let consulta = db('reservas')
      .leftJoin('usuarios', 'usuarios.id', 'reservas.usuario_id') // traz quem reservou
      .leftJoin('quadras', 'quadras.id', 'reservas.quadra_id') // traz o nome da quadra
      .select(
        'reservas.*',
        'usuarios.nome as nome_usuario',
        'usuarios.telefone as telefone_usuario',
        'usuarios.email as email_usuario',
        'quadras.nome as nome_quadra'
      );

    if (req.usuario.role !== 'admin') {
      consulta = consulta.where('reservas.usuario_id', req.usuario.id); // cliente so ve as proprias reservas
    }
    if (quadra_id) {
      consulta = consulta.andWhere('reservas.quadra_id', quadra_id); // filtro por quadra, se informado
    }
    if (data) {
      consulta = consulta.andWhere('reservas.data', data); // filtro por data, se informado
    }
    if (status) {
      consulta = consulta.andWhere('reservas.status', status); // filtro por status, se informado
    }

    const reservas = await consulta.orderBy([
      { column: 'reservas.data' },
      { column: 'reservas.hora_inicio' },
    ]); // ordena pela agenda cronologica
    return res.json(reservas);
  } catch (erro) {
    return next(erro);
  }
}

// GET /reservas/disponibilidade?quadra_id=&data= - mostra os horarios ja ocupados de uma quadra num dia
// Rota publica: quem nao e admin so recebe horario/status das reservas dos outros, nunca dados
// pessoais. O dono da reserva recebe a propria completa; o admin recebe tudo, com nome/telefone.
async function disponibilidade(req, res, next) {
  try {
    const { quadra_id, data } = req.query; // parametros obrigatorios para essa consulta

    if (!quadra_id || !data) {
      throw new AppError('quadra_id e data sao obrigatorios', 400);
    }

    const reservas = await db('reservas') // busca as reservas nao canceladas daquele dia/quadra
      .leftJoin('usuarios', 'usuarios.id', 'reservas.usuario_id')
      .select('reservas.*', 'usuarios.nome as nome_usuario', 'usuarios.telefone as telefone_usuario')
      .where({ 'reservas.quadra_id': quadra_id, 'reservas.data': data })
      .andWhere('reservas.status', '!=', 'cancelada')
      .orderBy('reservas.hora_inicio');

    const ehAdmin = req.usuario?.role === 'admin';
    const ocupados = reservas.map((reserva) => {
      if (ehAdmin || (req.usuario && reserva.usuario_id === req.usuario.id)) {
        return reserva; // admin ou dono: reserva completa
      }
      return { hora_inicio: reserva.hora_inicio, hora_fim: reserva.hora_fim, status: reserva.status }; // so o horario
    });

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

// POST /reservas - cria uma reserva avulsa (exige login). Reserva do cliente nasce "pendente"
// e aguarda o admin confirmar; reserva criada pelo admin ja nasce confirmada (regra 9).
async function criar(req, res, next) {
  try {
    const { quadra_id, data, hora_inicio, hora_fim } = req.body; // dados enviados pelo formulario

    if (!quadra_id || !data || !hora_inicio || !hora_fim) {
      throw new AppError('quadra_id, data, hora_inicio e hora_fim sao obrigatorios', 400);
    }

    const ehAdmin = req.usuario.role === 'admin';
    // Admin pode criar reserva em nome de outro usuario (ex: atendimento por telefone);
    // cliente logado so pode criar reserva para si mesmo
    const usuarioId = ehAdmin && req.body.usuario_id ? req.body.usuario_id : req.usuario.id;

    const reserva = await reservaService.criarReserva(db, {
      quadraId: quadra_id,
      usuarioId,
      data,
      horaInicio: hora_inicio,
      horaFim: hora_fim,
      confirmar: ehAdmin,
    });

    return res.status(201).json(reserva);
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /reservas/:id/confirmar - admin confirma uma reserva pendente (ex: apos receber o sinal)
async function confirmar(req, res, next) {
  try {
    const reserva = await reservaService.confirmarReserva(db, req.params.id);
    return res.json(reserva);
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
        'reservas.status', // pendente = aguardando o admin confirmar
        'quadras.nome as quadra_nome',
        // quem reservou logado usa o nome/telefone da conta; reservas antigas de visitante usam os dados informados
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

// PATCH /reservas/:id/cancelar - cancela uma reserva (dono ou admin). Para o admin, tambem e
// assim que se recusa uma reserva pendente.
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
    // forma_pagamento e texto livre (dinheiro, pix, cartao...), mas opcional e curto
    if (forma_pagamento != null && (typeof forma_pagamento !== 'string' || forma_pagamento.length > 50)) {
      throw new AppError('forma_pagamento deve ser um texto de ate 50 caracteres', 400);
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
  confirmar,
  cancelar,
  atualizarPagamento,
  contarNaoVisualizadas,
  listarNaoVisualizadas,
  marcarVisualizadas,
};
