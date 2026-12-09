// Historico de alteracoes: registra quem fez o que (ex: "Maria confirmou a reserva #12").
// usuario = req.usuario (equipe logada) ou null quando a acao veio do site publico/do sistema.
async function registrar(db, usuario, acao, descricao) {
  await db('historico').insert({
    usuario_id: usuario?.id ?? null,
    usuario_nome: usuario?.nome ?? null,
    acao,
    descricao,
  });
}

// Descricao curta de uma reserva para usar nas frases do historico
function descreverReserva(reserva, nomeQuadra) {
  const data = reserva.data.split('-').reverse().join('/'); // "2026-12-10" -> "10/12/2026"
  const quem = reserva.nome_cliente ? ` de ${reserva.nome_cliente}` : '';
  return `#${reserva.id}${quem} (${nomeQuadra || 'quadra ' + reserva.quadra_id}, ${data} ${reserva.hora_inicio}-${reserva.hora_fim})`;
}

module.exports = { registrar, descreverReserva };
