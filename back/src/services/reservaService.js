// Este arquivo concentra as REGRAS DE NEGOCIO da agenda:
// 1. nao pode reservar quadra inativa
// 2. cliente nao reserva no passado (a equipe pode lancar, ex: quem chegou sem reservar)
// 3. hora_fim deve ser maior que hora_inicio
// 4. a reserva precisa caber no horario de funcionamento da quadra naquele dia
// 5. nao pode reservar quadra em periodo de manutencao
// 5b. nao pode reservar horario de quadra reservada para um evento
// 6. nao pode haver sobreposicao de horario na mesma quadra (conflito de agenda)
// 7. cliente avulso nao tem conta: informa nome completo e telefone a cada reserva
// 8. reserva do site nasce "pendente" e so vira "confirmada" quando a equipe confirma (ex: depois
//    de receber o sinal). Pendente ja ocupa o horario, para ninguem reservar por cima.
// 9. pendente que ninguem confirma expira depois de X horas (configurado no estabelecimento)
// 10. valor = soma das faixas de preco do horario (ou valor_hora da quadra); a equipe pode
//     informar outro valor (ex: valor combinado com mensalista). O valor fica gravado na reserva:
//     mudar o preco depois nao altera reservas ja feitas.
// 11. sinal = percentual_sinal do estabelecimento sobre o valor, so para reservas do site
// 12. um mesmo telefone tem um limite de reservas pendentes, para ninguem travar a agenda
// 13. reserva cancelada nao pode ser cancelada de novo

const crypto = require('crypto');
const AppError = require('../utils/AppError'); // erro com status HTTP para regras violadas
const dataHora = require('../utils/dataHora'); // "agora"/"hoje" no fuso de Brasilia + validacao de formato
const horarioService = require('./horarioService');
const precoService = require('./precoService');
const historicoService = require('./historicoService');
const eventoService = require('./eventoService');

// Maximo de reservas futuras aguardando confirmacao para um mesmo telefone (regra 12)
const LIMITE_PENDENTES_POR_TELEFONE = 5;

// No Postgres travamos a linha da quadra durante a criacao da reserva (SELECT ... FOR UPDATE);
// o SQLite (dev/test) nao tem esse recurso, mas ja serializa as escritas sozinho
function ehPostgres(db) {
  return db.client.dialect === 'postgresql';
}

// Momento atual em Brasilia no formato "YYYY-MM-DD HH:MM", comparavel com `${data} ${hora}` das reservas
function agoraTexto() {
  return `${dataHora.hoje()} ${dataHora.horaAgora()}`;
}

// Executa fn dentro de uma transacao (reaproveita a transacao se ja estiver em uma)
function emTransacao(db, fn) {
  return db.isTransaction ? fn(db) : db.transaction(fn);
}

// Telefone so com digitos, com DDD (10 ou 11 digitos; aceita o 55 do Brasil na frente)
function normalizarTelefone(telefone) {
  const digitos = String(telefone || '').replace(/\D/g, '');
  if (digitos.length < 10 || digitos.length > 13) {
    throw new AppError('Informe um telefone com DDD (ex: 51 99999-9999)', 400);
  }
  return digitos;
}

// Nome completo: pelo menos nome e sobrenome
function validarNomeCompleto(nome) {
  const limpo = String(nome || '').trim().replace(/\s+/g, ' ');
  if (limpo.split(' ').length < 2 || limpo.length < 5) {
    throw new AppError('Informe o nome completo (nome e sobrenome)', 400);
  }
  if (limpo.length > 120) {
    throw new AppError('Nome muito longo', 400);
  }
  return limpo;
}

// Codigo aleatorio do link de acompanhamento da reserva (dificil de adivinhar)
function gerarCodigo() {
  return crypto.randomBytes(8).toString('hex').slice(0, 12);
}

function validarFormatoHorario(data, horaInicio, horaFim) {
  dataHora.validarData(data); // formato YYYY-MM-DD e data existente
  dataHora.validarHora(horaInicio, 'hora_inicio'); // HH:MM, senao a comparacao como texto falha ("7:00" > "10:00")
  dataHora.validarHora(horaFim, 'hora_fim', { permitirMeiaNoite: true });
  if (horaInicio >= horaFim) {
    throw new AppError('Horário de início deve ser anterior ao horário de fim', 400); // regra 3
  }
}

// Valida se a quadra existe e esta ativa (regra 1). travar = true bloqueia a linha da quadra ate o
// fim da transacao, para duas reservas simultaneas na mesma quadra nao passarem juntas pelas validacoes
async function validarQuadraAtiva(db, quadraId, { travar = false } = {}) {
  let consulta = db('quadras').where({ id: quadraId });
  if (travar && ehPostgres(db)) {
    consulta = consulta.forUpdate();
  }
  const quadra = await consulta.first();
  if (!quadra) {
    throw new AppError('Quadra não encontrada', 404);
  }
  if (!quadra.ativa) {
    throw new AppError('Quadra está inativa e não pode ser reservada', 400);
  }
  return quadra;
}

// Verifica se a data cai dentro de algum periodo de manutencao da quadra (regra 5)
async function verificarManutencao(db, quadraId, data) {
  const manutencao = await db('manutencoes')
    .where({ quadra_id: quadraId })
    .andWhere('data_inicio', '<=', data)
    .andWhere('data_fim', '>=', data)
    .first();
  if (manutencao) {
    throw new AppError('Quadra está em manutenção nesta data', 409);
  }
}

// Verifica se ja existe reserva ativa que sobrepoe o horario pedido (regra 6)
// ignorarReservaId serve para quando estamos editando uma reserva existente
async function verificarConflitoHorario(db, quadraId, data, horaInicio, horaFim, ignorarReservaId = null) {
  let consulta = db('reservas')
    .where({ quadra_id: quadraId, data })
    .andWhere('status', '!=', 'cancelada') // reserva cancelada nao ocupa mais o horario
    .andWhere('hora_inicio', '<', horaFim) // comeca antes do novo horario terminar
    .andWhere('hora_fim', '>', horaInicio); // termina depois do novo horario comecar
  if (ignorarReservaId) {
    consulta = consulta.andWhere('id', '!=', ignorarReservaId);
  }
  if (await consulta.first()) {
    throw new AppError('Já existe uma reserva para este horário nesta quadra', 409);
  }
}

// Todas as validacoes de agenda de um intervalo, compartilhadas por criar e editar
async function validarAgenda(db, { quadraId, data, horaInicio, horaFim, permitirPassado, ignorarReservaId = null }) {
  validarFormatoHorario(data, horaInicio, horaFim);
  if (!permitirPassado && `${data} ${horaInicio}` < agoraTexto()) {
    throw new AppError('Não é possível reservar um horário no passado', 400); // regra 2
  }
  const quadra = await validarQuadraAtiva(db, quadraId, { travar: true });
  await horarioService.validarDentroDoHorario(db, quadraId, data, horaInicio, horaFim); // regra 4
  await verificarManutencao(db, quadraId, data);
  await eventoService.verificarEvento(db, quadraId, data, horaInicio, horaFim); // regra 5b
  await verificarConflitoHorario(db, quadraId, data, horaInicio, horaFim, ignorarReservaId);
  return quadra;
}

// Valor informado pela equipe (regra 10): numero >= 0
function validarValorInformado(valor) {
  const numero = Number(valor);
  if (Number.isNaN(numero) || numero < 0) {
    throw new AppError('valor_cobrado deve ser um número maior ou igual a zero', 400);
  }
  return Number(numero.toFixed(2));
}

// Regra 9: cancela as pendentes mais antigas que o prazo configurado. Chamada antes de ler a agenda
// (nao depende de nenhum agendador externo, que nao existe no ambiente serverless da Vercel).
async function expirarPendentes(db) {
  const estabelecimento = await db('estabelecimentos').where({ id: 1 }).first();
  const horas = Number(estabelecimento?.horas_expiracao_pendente ?? 0);
  if (!horas) {
    return 0;
  }

  const limite = new Date(Date.now() - horas * 60 * 60 * 1000);
  // SQLite guarda created_at como texto UTC "YYYY-MM-DD HH:MM:SS"; Postgres compara timestamp direto
  const limiteBanco = ehPostgres(db) ? limite : limite.toISOString().replace('T', ' ').slice(0, 19);

  const expiradas = await db('reservas').where({ status: 'pendente' }).andWhere('created_at', '<', limiteBanco).select('id');
  if (!expiradas.length) {
    return 0;
  }

  const ids = expiradas.map((r) => r.id);
  await db('reservas')
    .whereIn('id', ids)
    .update({ status: 'cancelada', motivo_cancelamento: `expirada (sem confirmacao em ${horas}h)`, updated_at: db.fn.now() });
  await historicoService.registrar(
    db,
    null,
    'reserva.expirada',
    `${ids.length} reserva(s) pendente(s) expirada(s) sem confirmacao: #${ids.join(', #')}`
  );
  return ids.length;
}

// Busca a reserva com os dados de exibicao (nome da quadra e do cliente, avulso ou mensalista)
function consultaDetalhada(db) {
  return db('reservas')
    .leftJoin('quadras', 'quadras.id', 'reservas.quadra_id')
    .leftJoin('mensalistas', 'mensalistas.id', 'reservas.mensalista_id')
    .leftJoin('usuarios', 'usuarios.id', 'reservas.usuario_id')
    .select(
      'reservas.*',
      'quadras.nome as nome_quadra',
      'quadras.tipo_esporte as tipo_esporte',
      db.raw('coalesce(mensalistas.nome, reservas.nome_visitante, usuarios.nome) as nome_cliente'),
      db.raw('coalesce(mensalistas.telefone, reservas.telefone_visitante, usuarios.telefone) as telefone_cliente')
    );
}

async function buscarDetalhada(db, id) {
  const reserva = await consultaDetalhada(db).where('reservas.id', id).first();
  if (!reserva) {
    throw new AppError('Reserva não encontrada', 404);
  }
  return reserva;
}

// Cria uma reserva aplicando todas as regras acima, dentro de uma transacao (a verificacao de
// conflito e o insert acontecem juntos, sem que outra reserva da mesma quadra entre no meio).
// usuario = equipe logada (reserva ja nasce confirmada) ou null (cliente pelo site: nasce pendente).
async function criarReserva(db, dados, usuario = null) {
  return emTransacao(db, (trx) => criarReservaNaTransacao(trx, dados, usuario));
}

async function criarReservaNaTransacao(db, dados, usuario) {
  const { quadraId, data, horaInicio, horaFim, mensalistaId = null, valorCobrado = null, observacao = null } = dados;
  const ehEquipe = Boolean(usuario);

  const quadra = await validarAgenda(db, { quadraId, data, horaInicio, horaFim, permitirPassado: ehEquipe });

  // Quem e o cliente: mensalista cadastrado ou avulso com nome/telefone (regra 7)
  let nomeVisitante = null;
  let telefoneVisitante = null;
  let nomeCliente;
  if (mensalistaId) {
    if (!ehEquipe) {
      throw new AppError('Só a equipe reserva para mensalistas', 403);
    }
    const mensalista = await db('mensalistas').where({ id: mensalistaId }).first();
    if (!mensalista || !mensalista.ativo) {
      throw new AppError('Mensalista não encontrado ou inativo', 404);
    }
    nomeCliente = mensalista.nome;
  } else {
    nomeVisitante = validarNomeCompleto(dados.nome);
    telefoneVisitante = normalizarTelefone(dados.telefone);
    nomeCliente = nomeVisitante;
  }

  // Regra 12: um telefone nao acumula pendentes sem limite
  if (!ehEquipe) {
    const { total } = await db('reservas')
      .where({ telefone_visitante: telefoneVisitante, status: 'pendente' })
      .andWhere('data', '>=', dataHora.hoje())
      .count('id as total')
      .first();
    if (Number(total) >= LIMITE_PENDENTES_POR_TELEFONE) {
      throw new AppError(
        `Este telefone já tem ${LIMITE_PENDENTES_POR_TELEFONE} reservas aguardando confirmação. Aguarde a confirmação antes de reservar mais`,
        429
      );
    }
  }

  // Regra 10: valor pela tabela de precos, ou o valor que a equipe informou
  const valor =
    ehEquipe && valorCobrado !== null && valorCobrado !== undefined && valorCobrado !== ''
      ? validarValorInformado(valorCobrado)
      : await precoService.calcularValor(db, quadra, data, horaInicio, horaFim);

  // Regra 11: sinal so para reserva do site
  let valorSinal = 0;
  if (!ehEquipe) {
    const estabelecimento = await db('estabelecimentos').where({ id: quadra.estabelecimento_id }).first();
    const percentual = Number(estabelecimento?.percentual_sinal ?? 0);
    valorSinal = Number(((valor * percentual) / 100).toFixed(2));
  }

  const [{ id }] = await db('reservas')
    .insert({
      quadra_id: quadraId,
      usuario_id: null,
      mensalista_id: mensalistaId,
      nome_visitante: nomeVisitante,
      telefone_visitante: telefoneVisitante,
      data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      status: ehEquipe ? 'confirmada' : 'pendente', // regra 8
      status_pagamento: 'pendente',
      valor_cobrado: valor,
      valor_sinal: valorSinal,
      codigo: gerarCodigo(),
      observacao: ehEquipe ? observacao : null,
      visualizada_admin: ehEquipe, // reserva lancada pela propria equipe nao precisa de aviso
    })
    .returning('id');

  const reserva = await buscarDetalhada(db, id);
  await historicoService.registrar(
    db,
    usuario,
    'reserva.criada',
    `${ehEquipe ? 'Criou' : 'Pedido pelo site:'} reserva ${historicoService.descreverReserva(reserva, quadra.nome)} - R$ ${valor.toFixed(2)}`
  );
  return reserva;
}

// Reserva de varias datas de uma vez para um mensalista (ex: todas as tercas do mes).
// Datas com conflito/fechadas sao puladas e reportadas, sem travar as outras.
async function criarLoteMensalista(db, dados, usuario) {
  const { mensalistaId, quadraId, horaInicio, horaFim, datas, valorCobrado = null } = dados;
  if (!Array.isArray(datas) || datas.length === 0) {
    throw new AppError('Escolha pelo menos uma data', 400);
  }
  if (datas.length > 62) {
    throw new AppError('No máximo 62 datas por vez', 400);
  }

  const criadas = [];
  const puladas = [];
  for (const data of [...new Set(datas)].sort()) {
    try {
      if (data < dataHora.hoje()) {
        throw new AppError('Data já passou', 400);
      }
      criadas.push(
        await criarReserva(db, { quadraId, data, horaInicio, horaFim, mensalistaId, valorCobrado }, usuario)
      );
    } catch (erro) {
      if (!erro.status) {
        throw erro; // erro inesperado (banco fora do ar etc.): nao mascara como "pulada"
      }
      puladas.push({ data, motivo: erro.message });
    }
  }
  return { criadas, puladas };
}

// Equipe edita uma reserva: troca quadra/data/horario (revalidando a agenda), valor ou observacao
async function atualizarReserva(db, reservaId, campos, usuario) {
  return emTransacao(db, async (trx) => {
    const atual = await buscarDetalhada(trx, reservaId);
    if (atual.status === 'cancelada') {
      throw new AppError('Reserva cancelada não pode ser alterada', 409);
    }

    const novo = {
      quadraId: campos.quadra_id ?? atual.quadra_id,
      data: campos.data ?? atual.data,
      horaInicio: campos.hora_inicio ?? atual.hora_inicio,
      horaFim: campos.hora_fim ?? atual.hora_fim,
    };
    const mudouAgenda =
      Number(novo.quadraId) !== Number(atual.quadra_id) ||
      novo.data !== atual.data ||
      novo.horaInicio !== atual.hora_inicio ||
      novo.horaFim !== atual.hora_fim;

    const atualizacao = { updated_at: trx.fn.now() };
    const mudancas = [];

    if (mudouAgenda) {
      const quadra = await validarAgenda(trx, { ...novo, permitirPassado: true, ignorarReservaId: atual.id });
      Object.assign(atualizacao, {
        quadra_id: novo.quadraId,
        data: novo.data,
        hora_inicio: novo.horaInicio,
        hora_fim: novo.horaFim,
      });
      mudancas.push(`horario para ${quadra.nome} ${novo.data.split('-').reverse().join('/')} ${novo.horaInicio}-${novo.horaFim}`);
      if (campos.valor_cobrado === undefined) {
        atualizacao.valor_cobrado = await precoService.calcularValor(trx, quadra, novo.data, novo.horaInicio, novo.horaFim);
      }
    }
    if (campos.valor_cobrado !== undefined) {
      atualizacao.valor_cobrado = validarValorInformado(campos.valor_cobrado);
    }
    if (atualizacao.valor_cobrado !== undefined && Number(atualizacao.valor_cobrado) !== Number(atual.valor_cobrado)) {
      mudancas.push(`valor de R$ ${Number(atual.valor_cobrado).toFixed(2)} para R$ ${Number(atualizacao.valor_cobrado).toFixed(2)}`);
    }
    if (campos.observacao !== undefined) {
      atualizacao.observacao = campos.observacao ? String(campos.observacao).slice(0, 500) : null;
      mudancas.push('observacao');
    }

    if (!mudancas.length) {
      return atual;
    }

    await trx('reservas').where({ id: atual.id }).update(atualizacao);
    await historicoService.registrar(
      trx,
      usuario,
      'reserva.alterada',
      `Alterou a reserva ${historicoService.descreverReserva(atual, atual.nome_quadra)}: ${mudancas.join(', ')}`
    );
    return buscarDetalhada(trx, atual.id);
  });
}

// Equipe cancela (ou recusa, se pendente) qualquer reserva ativa (regra 13)
async function cancelarReserva(db, reservaId, usuario, motivo = null) {
  const reserva = await buscarDetalhada(db, reservaId);
  if (reserva.status === 'cancelada') {
    throw new AppError('Esta reserva já está cancelada', 409);
  }

  const motivoFinal = motivo ? String(motivo).slice(0, 200) : reserva.status === 'pendente' ? 'recusada pela equipe' : 'cancelada pela equipe';
  await db('reservas')
    .where({ id: reserva.id })
    .update({ status: 'cancelada', motivo_cancelamento: motivoFinal, updated_at: db.fn.now() });
  await historicoService.registrar(
    db,
    usuario,
    'reserva.cancelada',
    `${reserva.status === 'pendente' ? 'Recusou' : 'Cancelou'} a reserva ${historicoService.descreverReserva(reserva, reserva.nome_quadra)} (${motivoFinal})`
  );
  return buscarDetalhada(db, reserva.id);
}

// Cliente avulso cancela pelo link da reserva: so enquanto ainda esta pendente e nao comecou
async function cancelarPorCodigo(db, codigo) {
  const reserva = await consultaDetalhada(db).where('reservas.codigo', codigo).first();
  if (!reserva) {
    throw new AppError('Reserva não encontrada', 404);
  }
  if (reserva.status !== 'pendente') {
    throw new AppError(
      reserva.status === 'cancelada'
        ? 'Esta reserva ja esta cancelada'
        : 'Reserva ja confirmada: para cancelar, fale com o complexo pelo WhatsApp',
      409
    );
  }
  if (`${reserva.data} ${reserva.hora_inicio}` < agoraTexto()) {
    throw new AppError('Não é possível cancelar uma reserva que já começou ou já passou', 400);
  }

  await db('reservas')
    .where({ id: reserva.id })
    .update({ status: 'cancelada', motivo_cancelamento: 'cancelada pelo cliente', updated_at: db.fn.now() });
  await historicoService.registrar(
    db,
    null,
    'reserva.cancelada',
    `Cliente cancelou pelo site a reserva ${historicoService.descreverReserva(reserva, reserva.nome_quadra)}`
  );
  return buscarDetalhada(db, reserva.id);
}

// Equipe confirma uma reserva pendente (regra 8), normalmente depois de receber o sinal
async function confirmarReserva(db, reservaId, usuario) {
  const reserva = await buscarDetalhada(db, reservaId);
  if (reserva.status !== 'pendente') {
    throw new AppError(`Só é possível confirmar reserva pendente (está ${reserva.status})`, 409);
  }

  await db('reservas').where({ id: reserva.id }).update({ status: 'confirmada', updated_at: db.fn.now() });
  await historicoService.registrar(
    db,
    usuario,
    'reserva.confirmada',
    `Confirmou a reserva ${historicoService.descreverReserva(reserva, reserva.nome_quadra)}`
  );
  return buscarDetalhada(db, reserva.id);
}

// Equipe marca o pagamento de uma reserva
async function atualizarPagamento(db, reservaId, { status_pagamento, forma_pagamento }, usuario) {
  if (!['pendente', 'pago'].includes(status_pagamento)) {
    throw new AppError('status_pagamento deve ser "pendente" ou "pago"', 400);
  }
  if (forma_pagamento != null && (typeof forma_pagamento !== 'string' || forma_pagamento.length > 50)) {
    throw new AppError('forma_pagamento deve ser um texto de até 50 caracteres', 400);
  }

  const reserva = await buscarDetalhada(db, reservaId);
  await db('reservas')
    .where({ id: reserva.id })
    .update({ status_pagamento, forma_pagamento: forma_pagamento || null, updated_at: db.fn.now() });
  await historicoService.registrar(
    db,
    usuario,
    'reserva.pagamento',
    `Marcou como ${status_pagamento === 'pago' ? 'PAGA' : 'pagamento pendente'} a reserva ${historicoService.descreverReserva(reserva, reserva.nome_quadra)}${forma_pagamento ? ` (${forma_pagamento})` : ''}`
  );
  return buscarDetalhada(db, reserva.id);
}

// Monta a grade de horarios de 1h de uma quadra num dia, com o valor de cada horario e se esta livre.
// Usada pelo site (cliente escolhe os horarios) e pela agenda da equipe.
async function gradeDoDia(db, quadra, data) {
  const horario = await horarioService.horarioDoDia(db, quadra.id, data);
  const manutencao = await db('manutencoes')
    .where({ quadra_id: quadra.id })
    .andWhere('data_inicio', '<=', data)
    .andWhere('data_fim', '>=', data)
    .first();
  const reservas = await consultaDetalhada(db)
    .where({ 'reservas.quadra_id': quadra.id, 'reservas.data': data })
    .andWhere('reservas.status', '!=', 'cancelada')
    .orderBy('reservas.hora_inicio');
  const eventos = await eventoService.eventosDaQuadra(db, quadra.id, data);
  const eventoDiaTodo = eventos.find((e) => !e.hora_inicio) || null;

  const slots = [];
  if (horario.aberto) {
    const faixas = await precoService.faixasDoDia(db, quadra.id, data);
    const agora = agoraTexto();
    const fim = dataHora.paraMinutos(horario.fechamento);
    for (let inicio = dataHora.paraMinutos(horario.abertura); inicio + 60 <= fim; inicio += 60) {
      const horaInicio = dataHora.deMinutos(inicio);
      const horaFim = dataHora.deMinutos(inicio + 60);
      const reserva = reservas.find((r) => r.hora_inicio < horaFim && r.hora_fim > horaInicio) || null;
      const evento = eventos.find((e) => eventoService.ocupaHorario(e, horaInicio, horaFim));
      slots.push({
        hora_inicio: horaInicio,
        hora_fim: horaFim,
        valor: precoService.valorDoIntervalo(faixas, quadra.valor_hora, horaInicio, horaFim),
        passado: `${data} ${horaInicio}` < agora,
        reserva,
        evento: evento ? { id: evento.id, nome: evento.nome } : null,
      });
    }
  }

  return {
    aberto: horario.aberto && !manutencao && !eventoDiaTodo,
    abertura: horario.abertura,
    fechamento: horario.fechamento,
    motivo: manutencao ? 'Quadra em manutenção' : eventoDiaTodo ? `Reservada para o evento "${eventoDiaTodo.nome}"` : horario.motivo,
    emManutencao: Boolean(manutencao),
    slots,
    reservas,
    eventos,
  };
}

module.exports = {
  LIMITE_PENDENTES_POR_TELEFONE,
  normalizarTelefone,
  validarNomeCompleto,
  expirarPendentes,
  consultaDetalhada,
  buscarDetalhada,
  criarReserva,
  criarLoteMensalista,
  atualizarReserva,
  cancelarReserva,
  cancelarPorCodigo,
  confirmarReserva,
  atualizarPagamento,
  gradeDoDia,
  verificarConflitoHorario,
  verificarManutencao,
};
