// Regras dos eventos: periodo em que quadras (e o estadio) ficam reservados pela Ulbra e nao
// aparecem livres para locacao. Evento sem horario = dia todo; com horario = aquele horario em
// cada dia do periodo.
const AppError = require('../utils/AppError');
const dataHora = require('../utils/dataHora');
const historicoService = require('./historicoService');

const MAX_DIAS = 62; // periodo maximo de um evento

function dataBR(data) {
  return data.split('-').reverse().join('/');
}

// Texto curto do periodo: "12/12/2026 (dia todo)" ou "12/12 a 14/12/2026 08:00-12:00"
function descreverPeriodo(evento) {
  const dias = evento.data_inicio === evento.data_fim ? dataBR(evento.data_inicio) : `${dataBR(evento.data_inicio)} a ${dataBR(evento.data_fim)}`;
  return `${dias} ${evento.hora_inicio ? `${evento.hora_inicio}-${evento.hora_fim}` : '(dia todo)'}`;
}

// O evento ocupa o intervalo [horaInicio, horaFim) num dia em que ele acontece?
function ocupaHorario(evento, horaInicio, horaFim) {
  if (!evento.hora_inicio) {
    return true; // dia todo
  }
  return evento.hora_inicio < horaFim && evento.hora_fim > horaInicio;
}

// Eventos que usam a quadra na data
async function eventosDaQuadra(db, quadraId, data) {
  return db('eventos')
    .join('evento_quadras', 'evento_quadras.evento_id', 'eventos.id')
    .where('evento_quadras.quadra_id', quadraId)
    .andWhere('eventos.data_inicio', '<=', data)
    .andWhere('eventos.data_fim', '>=', data)
    .select('eventos.*')
    .orderBy('eventos.hora_inicio');
}

// Bloqueia reserva por cima de um evento
async function verificarEvento(db, quadraId, data, horaInicio, horaFim) {
  const eventos = await eventosDaQuadra(db, quadraId, data);
  const evento = eventos.find((e) => ocupaHorario(e, horaInicio, horaFim));
  if (evento) {
    throw new AppError(`Quadra reservada para o evento "${evento.nome}" neste horário`, 409);
  }
}

// Dois periodos (datas + horario) se cruzam?
function periodosSeCruzam(a, b) {
  if (a.data_inicio > b.data_fim || b.data_inicio > a.data_fim) {
    return false;
  }
  if (!a.hora_inicio || !b.hora_inicio) {
    return true;
  }
  return a.hora_inicio < b.hora_fim && b.hora_inicio < a.hora_fim;
}

// Le e valida os dados do formulario
function validarDados(corpo) {
  const nome = String(corpo.nome || '').trim().replace(/\s+/g, ' ');
  if (nome.length < 3) {
    throw new AppError('Informe o nome do evento', 400);
  }
  if (nome.length > 120) {
    throw new AppError('Nome do evento muito longo', 400);
  }
  const descricao = corpo.descricao ? String(corpo.descricao).trim().slice(0, 500) : null;

  const dataInicio = corpo.data_inicio;
  const dataFim = corpo.data_fim || corpo.data_inicio;
  dataHora.validarData(dataInicio, 'data_inicio');
  dataHora.validarData(dataFim, 'data_fim');
  if (dataFim < dataInicio) {
    throw new AppError('A data final não pode ser antes da inicial', 400);
  }
  const dias = (Date.parse(`${dataFim}T00:00:00Z`) - Date.parse(`${dataInicio}T00:00:00Z`)) / 86400000 + 1;
  if (dias > MAX_DIAS) {
    throw new AppError(`Um evento pode ter no máximo ${MAX_DIAS} dias`, 400);
  }
  if (dataFim < dataHora.hoje()) {
    throw new AppError('Este período já passou', 400);
  }

  let horaInicio = null;
  let horaFim = null;
  if (!corpo.dia_todo) {
    horaInicio = corpo.hora_inicio;
    horaFim = corpo.hora_fim;
    dataHora.validarHora(horaInicio, 'hora_inicio');
    dataHora.validarHora(horaFim, 'hora_fim', { permitirMeiaNoite: true });
    if (horaInicio >= horaFim) {
      throw new AppError('O horário de início deve ser antes do fim', 400);
    }
  }

  const quadraIds = [...new Set((Array.isArray(corpo.quadra_ids) ? corpo.quadra_ids : []).map(Number))];
  if (quadraIds.some((id) => !Number.isInteger(id) || id <= 0)) {
    throw new AppError('Lista de quadras inválida', 400);
  }
  const estadio = Boolean(corpo.estadio);
  if (!quadraIds.length && !estadio) {
    throw new AppError('Escolha pelo menos uma quadra ou o estádio', 400);
  }

  return { nome, descricao, data_inicio: dataInicio, data_fim: dataFim, hora_inicio: horaInicio, hora_fim: horaFim, estadio, quadraIds };
}

// Cria o evento. Nao cancela reservas sozinho: se ja houver reserva ativa no periodo, recusa e lista
// quais sao, para o admin cancelar/remarcar (e avisar o cliente) antes.
async function criarEvento(db, corpo, usuario) {
  const dados = validarDados(corpo);

  return db.transaction(async (trx) => {
    if (dados.quadraIds.length) {
      const quadras = await trx('quadras').whereIn('id', dados.quadraIds).select('id', 'nome');
      if (quadras.length !== dados.quadraIds.length) {
        throw new AppError('Quadra não encontrada', 404);
      }

      // Reservas ativas que caem no periodo
      let consulta = trx('reservas')
        .leftJoin('quadras', 'quadras.id', 'reservas.quadra_id')
        .leftJoin('mensalistas', 'mensalistas.id', 'reservas.mensalista_id')
        .whereIn('reservas.quadra_id', dados.quadraIds)
        .andWhere('reservas.status', '!=', 'cancelada')
        .andWhere('reservas.data', '>=', dados.data_inicio)
        .andWhere('reservas.data', '<=', dados.data_fim);
      if (dados.hora_inicio) {
        consulta = consulta.andWhere('reservas.hora_inicio', '<', dados.hora_fim).andWhere('reservas.hora_fim', '>', dados.hora_inicio);
      }
      const conflitos = await consulta
        .select('reservas.id', 'reservas.data', 'reservas.hora_inicio', 'reservas.hora_fim', 'quadras.nome as nome_quadra', trx.raw('coalesce(mensalistas.nome, reservas.nome_visitante) as nome_cliente'))
        .orderBy(['reservas.data', 'reservas.hora_inicio']);
      if (conflitos.length) {
        const lista = conflitos
          .slice(0, 5)
          .map((r) => `${r.nome_quadra} ${dataBR(r.data)} ${r.hora_inicio} (${r.nome_cliente || 'reserva #' + r.id})`)
          .join('; ');
        const erro = new AppError(
          `Já existem ${conflitos.length} reserva(s) nesse período: ${lista}${conflitos.length > 5 ? '...' : ''}. Cancele ou remarque na agenda antes de criar o evento.`,
          409
        );
        throw erro;
      }
    }

    // Outro evento ja usando as mesmas quadras / o estadio no mesmo periodo
    const candidatos = await trx('eventos').where('data_inicio', '<=', dados.data_fim).andWhere('data_fim', '>=', dados.data_inicio);
    for (const outro of candidatos) {
      if (!periodosSeCruzam(outro, dados)) continue;
      if (dados.estadio && outro.estadio) {
        throw new AppError(`O estádio já está reservado para o evento "${outro.nome}" nesse período`, 409);
      }
      if (dados.quadraIds.length) {
        const usadas = await trx('evento_quadras').where({ evento_id: outro.id }).whereIn('quadra_id', dados.quadraIds).first();
        if (usadas) {
          throw new AppError(`Quadra já reservada para o evento "${outro.nome}" nesse período`, 409);
        }
      }
    }

    const { quadraIds, ...colunas } = dados;
    const [{ id }] = await trx('eventos').insert({ ...colunas, criado_por: usuario?.nome ?? null }).returning('id');
    if (quadraIds.length) {
      await trx('evento_quadras').insert(quadraIds.map((quadraId) => ({ evento_id: id, quadra_id: quadraId })));
    }
    const evento = await buscar(trx, id);
    const locais = [...evento.quadras.map((q) => q.nome), ...(evento.estadio ? ['Estádio de futebol'] : [])].join(', ');
    await historicoService.registrar(trx, usuario, 'evento.criado', `Criou o evento "${evento.nome}" em ${descreverPeriodo(evento)}: ${locais}`);
    return evento;
  });
}

// Evento com a lista de quadras
async function buscar(db, id) {
  const evento = await db('eventos').where({ id }).first();
  if (!evento) {
    throw new AppError('Evento não encontrado', 404);
  }
  evento.estadio = Boolean(evento.estadio);
  evento.quadras = await db('evento_quadras')
    .join('quadras', 'quadras.id', 'evento_quadras.quadra_id')
    .where('evento_quadras.evento_id', id)
    .select('quadras.id', 'quadras.nome')
    .orderBy('quadras.nome');
  return evento;
}

// Lista eventos (por padrao so os que ainda nao terminaram)
async function listar(db, { incluirPassados = false } = {}) {
  let consulta = db('eventos').select('id');
  if (!incluirPassados) {
    consulta = consulta.where('data_fim', '>=', dataHora.hoje());
  }
  const linhas = await consulta.orderBy([{ column: 'data_inicio' }, { column: 'hora_inicio' }]);
  const eventos = [];
  for (const { id } of linhas) {
    eventos.push(await buscar(db, id));
  }
  return eventos;
}

async function remover(db, id, usuario) {
  const evento = await buscar(db, id);
  await db('eventos').where({ id }).del(); // evento_quadras sai junto (cascade)
  await db('evento_quadras').where({ evento_id: id }).del(); // SQLite sem foreign_keys ligado
  await historicoService.registrar(db, usuario, 'evento.removido', `Removeu o evento "${evento.nome}" (${descreverPeriodo(evento)}): horários liberados`);
}

module.exports = { ocupaHorario, eventosDaQuadra, verificarEvento, criarEvento, buscar, listar, remover, descreverPeriodo };
