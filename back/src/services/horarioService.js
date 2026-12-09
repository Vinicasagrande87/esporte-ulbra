// Horario de funcionamento das quadras: semanal (por quadra e dia da semana) com excecoes por data.
// A excecao de uma quadra especifica vale mais que a excecao geral (quadra_id null), que vale mais
// que o horario semanal. Dia sem horario semanal cadastrado = fechado.
const AppError = require('../utils/AppError');
const dataHora = require('../utils/dataHora');

// Devolve como a quadra funciona numa data: { aberto, abertura, fechamento, motivo }
async function horarioDoDia(db, quadraId, data) {
  const excecoes = await db('excecoes_horario')
    .where({ data })
    .andWhere((consulta) => consulta.where({ quadra_id: quadraId }).orWhereNull('quadra_id'));
  const excecao = excecoes.find((e) => e.quadra_id != null) || excecoes[0];

  if (excecao) {
    if (excecao.fechado) {
      return { aberto: false, abertura: null, fechamento: null, motivo: excecao.motivo || 'Fechado nesta data' };
    }
    return { aberto: true, abertura: excecao.hora_abertura, fechamento: excecao.hora_fechamento, motivo: excecao.motivo || null };
  }

  const semanal = await db('horarios_funcionamento')
    .where({ quadra_id: quadraId, dia_semana: dataHora.diaDaSemana(data) })
    .first();
  if (!semanal) {
    return { aberto: false, abertura: null, fechamento: null, motivo: 'Fechado neste dia da semana' };
  }
  return { aberto: true, abertura: semanal.hora_abertura, fechamento: semanal.hora_fechamento, motivo: null };
}

// Garante que o intervalo pedido cabe inteiro dentro do horario de funcionamento do dia
async function validarDentroDoHorario(db, quadraId, data, horaInicio, horaFim) {
  const horario = await horarioDoDia(db, quadraId, data);
  if (!horario.aberto) {
    throw new AppError(`A quadra nao funciona nesta data (${horario.motivo})`, 400);
  }
  if (horaInicio < horario.abertura || horaFim > horario.fechamento) {
    throw new AppError(`Fora do horario de funcionamento (${horario.abertura} as ${horario.fechamento})`, 400);
  }
  return horario;
}

// Valida a lista de dias enviada pelo admin para o horario semanal de uma quadra
function validarDiasSemana(dias) {
  if (!Array.isArray(dias)) {
    throw new AppError('dias deve ser uma lista', 400);
  }
  for (const dia of dias) {
    if (!Number.isInteger(dia.dia_semana) || dia.dia_semana < 0 || dia.dia_semana > 6) {
      throw new AppError('dia_semana deve ser um numero entre 0 (domingo) e 6 (sabado)', 400);
    }
    if (!dia.aberto) {
      continue;
    }
    dataHora.validarHora(dia.hora_abertura, 'hora_abertura');
    dataHora.validarHora(dia.hora_fechamento, 'hora_fechamento', { permitirMeiaNoite: true });
    if (dia.hora_abertura >= dia.hora_fechamento) {
      throw new AppError('A abertura deve ser antes do fechamento', 400);
    }
  }
}

module.exports = { horarioDoDia, validarDentroDoHorario, validarDiasSemana };
