// Este arquivo concentra as REGRAS DE NEGOCIO da agenda:
// 1. nao pode reservar quadra inativa
// 2. nao pode reservar no passado
// 3. hora_fim deve ser maior que hora_inicio
// 4. nao pode reservar quadra em periodo de manutencao
// 5. nao pode haver sobreposicao de horario na mesma quadra (conflito de agenda)
// 6. reserva recorrente gera ocorrencias futuras, mas cada ocorrencia pode ser
//    cancelada isoladamente sem afetar a serie inteira
// 7. cliente so pode cancelar a propria reserva (avulsa ou recorrente); admin cancela qualquer uma
// 8. reservar exige conta: toda reserva pertence a um usuario cadastrado
// 9. reserva feita pelo cliente nasce "pendente" e so vira "confirmada" quando o admin confirma
//    (ex: depois de receber o sinal). Pendente ja ocupa o horario, para ninguem reservar por cima.
// 10. sinal = percentual_sinal do estabelecimento sobre o valor da reserva, gravado na criacao

const AppError = require('../utils/AppError'); // erro com status HTTP para regras violadas

// Quantos dias para frente geramos ocorrencias de uma recorrencia sem data_fim definida
const HORIZONTE_RECORRENCIA_DIAS = 90;

// Valida se a quadra existe e esta ativa; lanca erro caso contrario
async function validarQuadraAtiva(db, quadraId) {
  const quadra = await db('quadras').where({ id: quadraId }).first(); // busca a quadra pelo id
  if (!quadra) {
    throw new AppError('Quadra nao encontrada', 404); // 404 = recurso inexistente
  }
  if (!quadra.ativa) {
    throw new AppError('Quadra esta inativa e nao pode ser reservada', 400); // regra de negocio 1
  }
  return quadra; // devolve a quadra para quem chamou reaproveitar (ex: valor_hora)
}

// Valida que hora_fim e maior que hora_inicio (regra de negocio 3)
function validarIntervaloHorario(horaInicio, horaFim) {
  if (horaInicio >= horaFim) {
    throw new AppError('Horario de inicio deve ser anterior ao horario de fim', 400);
  }
}

// Valida que a reserva nao esta sendo feita para uma data/hora que ja passou (regra de negocio 2)
function validarNaoEhPassado(data, horaInicio) {
  const agora = new Date(); // momento atual
  const inicioReserva = new Date(`${data}T${horaInicio}`); // monta a data/hora da reserva
  if (inicioReserva < agora) {
    throw new AppError('Nao e possivel reservar um horario no passado', 400);
  }
}

// Verifica se a data cai dentro de algum periodo de manutencao da quadra (regra de negocio 4)
async function verificarManutencao(db, quadraId, data) {
  const manutencao = await db('manutencoes') // consulta a tabela de manutencoes
    .where({ quadra_id: quadraId }) // so dessa quadra
    .andWhere('data_inicio', '<=', data) // que comecou antes ou no dia da reserva
    .andWhere('data_fim', '>=', data) // e termina depois ou no dia da reserva
    .first(); // pega a primeira que bater (so precisamos saber se existe)

  if (manutencao) {
    throw new AppError('Quadra esta em manutencao nesta data', 409); // 409 = conflito de estado
  }
}

// Verifica se ja existe reserva ativa que sobrepoe o horario pedido (regra de negocio 5)
// ignorarReservaId serve para quando estamos editando uma reserva existente
async function verificarConflitoHorario(db, quadraId, data, horaInicio, horaFim, ignorarReservaId = null) {
  let consulta = db('reservas')
    .where({ quadra_id: quadraId, data }) // mesma quadra e mesmo dia
    .andWhere('status', '!=', 'cancelada') // reserva cancelada nao ocupa mais o horario
    .andWhere('hora_inicio', '<', horaFim) // comeca antes do novo horario terminar
    .andWhere('hora_fim', '>', horaInicio); // termina depois do novo horario comecar
  // as duas condicoes acima juntas capturam qualquer tipo de sobreposicao de intervalo

  if (ignorarReservaId) {
    consulta = consulta.andWhere('id', '!=', ignorarReservaId); // nao compara a reserva com ela mesma
  }

  const conflito = await consulta.first(); // executa a consulta e pega o primeiro resultado
  if (conflito) {
    throw new AppError('Ja existe uma reserva para este horario nesta quadra', 409); // 409 = conflito
  }
}

// Cria uma reserva avulsa, aplicando todas as regras de negocio acima.
// "confirmar" = true quando quem cria e o admin (ele mesmo ja esta aprovando a reserva).
async function criarReserva(
  db,
  { quadraId, usuarioId, data, horaInicio, horaFim, recorrenciaId = null, confirmar = false }
) {
  if (!usuarioId) {
    throw new AppError('E preciso estar logado para reservar', 401); // regra 8
  }
  const usuario = await db('usuarios').where({ id: usuarioId }).first();
  if (!usuario) {
    throw new AppError('Usuario da reserva nao encontrado', 404);
  }

  validarIntervaloHorario(horaInicio, horaFim); // regra 3
  validarNaoEhPassado(data, horaInicio); // regra 2
  const quadra = await validarQuadraAtiva(db, quadraId); // regra 1
  await verificarManutencao(db, quadraId, data); // regra 4
  await verificarConflitoHorario(db, quadraId, data, horaInicio, horaFim); // regra 5

  // Calcula o valor cobrado a partir da duracao da reserva e do valor_hora da quadra
  const [horaIni, minIni] = horaInicio.split(':').map(Number); // separa hora e minuto do inicio
  const [horaFimNum, minFim] = horaFim.split(':').map(Number); // separa hora e minuto do fim
  const minutosTotais = (horaFimNum * 60 + minFim) - (horaIni * 60 + minIni); // duracao em minutos
  const valorCobrado = Number(((minutosTotais / 60) * quadra.valor_hora).toFixed(2)); // valor proporcional

  // Sinal antecipado (regra 10): % configurado no estabelecimento da quadra
  const estabelecimento = await db('estabelecimentos').where({ id: quadra.estabelecimento_id }).first();
  const percentualSinal = Number(estabelecimento?.percentual_sinal ?? 0);
  const valorSinal = Number(((valorCobrado * percentualSinal) / 100).toFixed(2));

  // Insere a reserva no banco e retorna o id gerado (.returning('id') funciona tanto no
  // Postgres, que exige explicitamente, quanto no SQLite)
  const [{ id }] = await db('reservas')
    .insert({
      quadra_id: quadraId,
      usuario_id: usuarioId,
      recorrencia_id: recorrenciaId,
      data,
      hora_inicio: horaInicio,
      hora_fim: horaFim,
      status: confirmar ? 'confirmada' : 'pendente', // regra 9: cliente aguarda confirmacao do admin
      status_pagamento: 'pendente', // pagamento comeca pendente ate o admin marcar como pago
      valor_cobrado: valorCobrado,
      valor_sinal: valorSinal,
    })
    .returning('id');

  return db('reservas').where({ id }).first(); // devolve a reserva recem-criada
}

// Cancela uma reserva especifica, respeitando quem pode cancelar (regra de negocio 7)
async function cancelarReserva(db, reservaId, usuarioLogado) {
  const reserva = await db('reservas').where({ id: reservaId }).first(); // busca a reserva
  if (!reserva) {
    throw new AppError('Reserva nao encontrada', 404);
  }

  // Cliente comum so pode cancelar reserva que seja dele; admin pode cancelar qualquer uma
  const ehDono = reserva.usuario_id === usuarioLogado.id;
  if (usuarioLogado.role !== 'admin' && !ehDono) {
    throw new AppError('Voce so pode cancelar suas proprias reservas', 403);
  }

  await db('reservas').where({ id: reservaId }).update({ status: 'cancelada' }); // atualiza o status
  return db('reservas').where({ id: reservaId }).first(); // devolve a reserva atualizada
}

// Admin confirma uma reserva pendente (regra 9), normalmente depois de receber o sinal
async function confirmarReserva(db, reservaId) {
  const reserva = await db('reservas').where({ id: reservaId }).first();
  if (!reserva) {
    throw new AppError('Reserva nao encontrada', 404);
  }
  if (reserva.status !== 'pendente') {
    throw new AppError(`So e possivel confirmar reserva pendente (esta ${reserva.status})`, 409);
  }

  await db('reservas').where({ id: reservaId }).update({ status: 'confirmada' });
  return db('reservas').where({ id: reservaId }).first();
}

// Gera as ocorrencias (linhas em "reservas") a partir de um "molde" de recorrencia
// Ocorrencias com conflito de horario/manutencao sao puladas e reportadas, nao travam a serie inteira
async function gerarOcorrencias(db, recorrencia, { confirmar = false } = {}) {
  const criadas = []; // reservas criadas com sucesso
  const puladas = []; // datas que nao puderam ser geradas, com o motivo

  const dataInicio = new Date(`${recorrencia.data_inicio}T00:00:00`); // primeiro dia possivel
  const limiteHorizonte = new Date(dataInicio); // data limite quando nao ha data_fim
  limiteHorizonte.setDate(limiteHorizonte.getDate() + HORIZONTE_RECORRENCIA_DIAS); // soma o horizonte
  const dataFim = recorrencia.data_fim ? new Date(`${recorrencia.data_fim}T00:00:00`) : limiteHorizonte; // usa o menor entre data_fim e horizonte

  // Avanca dia a dia desde data_inicio ate dataFim procurando o dia da semana certo
  for (let data = new Date(dataInicio); data <= dataFim; data.setDate(data.getDate() + 1)) {
    if (data.getDay() !== recorrencia.dia_semana) {
      continue; // pula dias que nao batem com o dia da semana da recorrencia
    }

    const dataFormatada = data.toISOString().slice(0, 10); // formato YYYY-MM-DD usado no banco

    try {
      // Reaproveita a mesma logica de validacao/criacao da reserva avulsa
      const reserva = await criarReserva(db, {
        quadraId: recorrencia.quadra_id,
        usuarioId: recorrencia.usuario_id,
        data: dataFormatada,
        horaInicio: recorrencia.hora_inicio,
        horaFim: recorrencia.hora_fim,
        recorrenciaId: recorrencia.id, // marca de qual recorrencia essa ocorrencia veio
        confirmar, // criada pelo admin ja nasce confirmada
      });
      criadas.push(reserva); // registra sucesso
    } catch (erro) {
      // Data no passado (na primeira semana) ou conflito de horario/manutencao: pula essa ocorrencia
      puladas.push({ data: dataFormatada, motivo: erro.message });
    }
  }

  return { criadas, puladas }; // devolve o resultado para o controller informar o usuario
}

// Cancela a serie inteira: desativa a recorrencia e cancela as ocorrencias futuras ainda nao canceladas
async function cancelarRecorrencia(db, recorrenciaId, usuarioLogado) {
  const recorrencia = await db('reservas_recorrentes').where({ id: recorrenciaId }).first(); // busca a recorrencia
  if (!recorrencia) {
    throw new AppError('Recorrencia nao encontrada', 404);
  }

  // Cliente comum so pode cancelar recorrencia que seja dele; admin cancela qualquer uma (mesma regra 7 da reserva avulsa)
  const ehDono = recorrencia.usuario_id === usuarioLogado.id;
  if (usuarioLogado.role !== 'admin' && !ehDono) {
    throw new AppError('Voce so pode cancelar suas proprias recorrencias', 403);
  }

  await db('reservas_recorrentes').where({ id: recorrenciaId }).update({ ativa: false }); // encerra a serie

  const hoje = new Date().toISOString().slice(0, 10); // data de hoje no formato do banco
  await db('reservas') // cancela so as ocorrencias futuras (o passado nao faz sentido alterar)
    .where({ recorrencia_id: recorrenciaId })
    .andWhere('data', '>=', hoje)
    .andWhere('status', '!=', 'cancelada')
    .update({ status: 'cancelada' });

  return db('reservas_recorrentes').where({ id: recorrenciaId }).first(); // devolve a recorrencia atualizada
}

// Admin confirma de uma vez todas as ocorrencias futuras pendentes de uma serie
async function confirmarRecorrencia(db, recorrenciaId) {
  const recorrencia = await db('reservas_recorrentes').where({ id: recorrenciaId }).first();
  if (!recorrencia) {
    throw new AppError('Recorrencia nao encontrada', 404);
  }

  const hoje = new Date().toISOString().slice(0, 10);
  const confirmadas = await db('reservas')
    .where({ recorrencia_id: recorrenciaId, status: 'pendente' })
    .andWhere('data', '>=', hoje)
    .update({ status: 'confirmada' });

  return { recorrencia, confirmadas };
}

// Exporta todas as funcoes usadas pelos controllers
module.exports = {
  criarReserva,
  cancelarReserva,
  confirmarReserva,
  gerarOcorrencias,
  cancelarRecorrencia,
  confirmarRecorrencia,
  verificarConflitoHorario,
  verificarManutencao,
};
