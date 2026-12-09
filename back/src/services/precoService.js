// Calculo do valor de uma reserva: cada minuto e cobrado pelo valor/hora da faixa de preco que
// cobre aquele horario (quadra + dia da semana), ou pelo valor_hora base da quadra fora das faixas.
// Assim uma reserva das 17h as 19h com faixa "18h-23h = R$ 120" cobra 1h base + 1h a R$ 120.
const dataHora = require('../utils/dataHora');

async function faixasDoDia(db, quadraId, data) {
  return db('faixas_preco').where({ quadra_id: quadraId, dia_semana: dataHora.diaDaSemana(data) });
}

// Valor/hora que vale num minuto especifico do dia
function valorHoraNoMinuto(minuto, faixas, valorBase) {
  const faixa = faixas.find(
    (f) => dataHora.paraMinutos(f.hora_inicio) <= minuto && minuto < dataHora.paraMinutos(f.hora_fim)
  );
  return Number(faixa ? faixa.valor_hora : valorBase);
}

// Soma o valor do intervalo [horaInicio, horaFim) usando as faixas ja carregadas
function valorDoIntervalo(faixas, valorBase, horaInicio, horaFim) {
  let total = 0;
  for (let minuto = dataHora.paraMinutos(horaInicio); minuto < dataHora.paraMinutos(horaFim); minuto++) {
    total += valorHoraNoMinuto(minuto, faixas, valorBase) / 60;
  }
  return Number(total.toFixed(2));
}

async function calcularValor(db, quadra, data, horaInicio, horaFim) {
  const faixas = await faixasDoDia(db, quadra.id, data);
  return valorDoIntervalo(faixas, quadra.valor_hora, horaInicio, horaFim);
}

module.exports = { faixasDoDia, valorDoIntervalo, calcularValor };
