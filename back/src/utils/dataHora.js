// Funcoes de data/hora que sempre usam o fuso do complexo (Brasilia), e nao o fuso do servidor.
// Na Vercel o servidor roda em UTC: sem isso, "agora" fica 3h adiantado e a API recusa como
// "passado" reservas para as proximas horas, e "hoje" vira o dia seguinte depois das 21h.
const AppError = require('./AppError');

const FUSO_HORARIO = 'America/Sao_Paulo';

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/; // YYYY-MM-DD
const REGEX_HORA = /^([01]\d|2[0-3]):[0-5]\d$/; // HH:MM, 00:00 a 23:59

// Monta as partes (ano, mes, dia, hora, minuto) do momento atual no fuso do complexo
function partesAgora() {
  const formatador = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_HORARIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const partes = {};
  for (const { type, value } of formatador.formatToParts(new Date())) {
    partes[type] = value;
  }
  return partes;
}

// Data de hoje no fuso do complexo, no formato YYYY-MM-DD usado no banco
function hoje() {
  const { year, month, day } = partesAgora();
  return `${year}-${month}-${day}`;
}

// Hora atual no fuso do complexo, no formato HH:MM
function horaAgora() {
  const { hour, minute } = partesAgora();
  return `${hour}:${minute}`;
}

// Valida que a data esta no formato YYYY-MM-DD e existe no calendario (rejeita 2026-02-31)
function validarData(data, campo = 'data') {
  if (typeof data !== 'string' || !REGEX_DATA.test(data)) {
    throw new AppError(`${campo} deve estar no formato AAAA-MM-DD`, 400);
  }
  const convertida = new Date(`${data}T00:00:00Z`);
  if (Number.isNaN(convertida.getTime()) || convertida.toISOString().slice(0, 10) !== data) {
    throw new AppError(`${campo} inválida`, 400);
  }
}

// Valida que a hora esta no formato HH:MM (com zero a esquerda), para a comparacao como texto funcionar.
// permitirMeiaNoite aceita "24:00", usado como horario de FIM (fecha/termina a meia-noite).
function validarHora(hora, campo = 'hora', { permitirMeiaNoite = false } = {}) {
  if (permitirMeiaNoite && hora === '24:00') {
    return;
  }
  if (typeof hora !== 'string' || !REGEX_HORA.test(hora)) {
    throw new AppError(`${campo} deve estar no formato HH:MM`, 400);
  }
}

// "HH:MM" -> minutos desde a meia-noite ("24:00" -> 1440)
function paraMinutos(hora) {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

// minutos desde a meia-noite -> "HH:MM"
function deMinutos(minutos) {
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
}

// Dia da semana (0 = domingo ... 6 = sabado) de uma data "YYYY-MM-DD", sem depender do fuso do servidor
function diaDaSemana(data) {
  return new Date(`${data}T00:00:00Z`).getUTCDay();
}

module.exports = { hoje, horaAgora, validarData, validarHora, paraMinutos, deMinutos, diaDaSemana };
