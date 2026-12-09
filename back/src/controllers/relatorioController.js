// Controller de relatorios (admin). O admin escolhe o periodo e quais relatorios quer; a rota
// /relatorios/completo devolve os dados de todos os escolhidos de uma vez e o front gera o PDF.
const db = require('../db');
const AppError = require('../utils/AppError');
const dataHora = require('../utils/dataHora');
const funcionarioService = require('../services/funcionarioService');

// Relatorios disponiveis, na ordem em que aparecem no PDF
const TIPOS = ['resumo', 'faturamento', 'ocupacao', 'mensalistas', 'reservas', 'agua', 'luz', 'profissionais', 'outras', 'manutencoes'];

// Categoria de despesa usada por cada relatorio de gasto
const CATEGORIA_DO_TIPO = { agua: 'agua', luz: 'luz', profissionais: 'funcionarios', outras: 'outro' };

const numero = (valor) => Number(Number(valor || 0).toFixed(2));

function horasDaReserva(reserva) {
  return (dataHora.paraMinutos(reserva.hora_fim) - dataHora.paraMinutos(reserva.hora_inicio)) / 60;
}

// Reservas confirmadas do periodo (as que contam como faturamento)
function reservasConfirmadas(inicio, fim) {
  return db('reservas')
    .leftJoin('quadras', 'quadras.id', 'reservas.quadra_id')
    .leftJoin('mensalistas', 'mensalistas.id', 'reservas.mensalista_id')
    .where('reservas.status', 'confirmada')
    .andWhere('reservas.data', '>=', inicio)
    .andWhere('reservas.data', '<=', fim)
    .select(
      'reservas.*',
      'quadras.nome as nome_quadra',
      'mensalistas.nome as nome_mensalista',
      db.raw('coalesce(mensalistas.nome, reservas.nome_visitante) as nome_cliente')
    )
    .orderBy([{ column: 'reservas.data' }, { column: 'reservas.hora_inicio' }]);
}

function despesasDoPeriodo(inicio, fim) {
  return db('despesas').where('data', '>=', inicio).andWhere('data', '<=', fim).orderBy('data');
}

// Manutencao entra no periodo pela data de inicio
function manutencoesDoPeriodo(inicio, fim) {
  return db('manutencoes')
    .join('quadras', 'quadras.id', 'manutencoes.quadra_id')
    .where('manutencoes.data_inicio', '>=', inicio)
    .andWhere('manutencoes.data_inicio', '<=', fim)
    .select('manutencoes.*', 'quadras.nome as nome_quadra')
    .orderBy('manutencoes.data_inicio');
}

// Agrupa linhas por uma chave somando os campos informados
function agrupar(linhas, chave, criar) {
  const mapa = new Map();
  for (const linha of linhas) {
    const k = linha[chave];
    if (!mapa.has(k)) {
      mapa.set(k, criar(linha));
    }
    mapa.get(k).itens.push(linha);
  }
  return [...mapa.values()];
}

// Resumo financeiro do periodo: faturamento x gastos x lucro
async function calcularResumo(inicio, fim) {
  const [reservas, despesas, manutencoes] = await Promise.all([
    reservasConfirmadas(inicio, fim),
    despesasDoPeriodo(inicio, fim),
    manutencoesDoPeriodo(inicio, fim),
  ]);
  const faturamento = numero(reservas.reduce((s, r) => s + Number(r.valor_cobrado), 0));
  const recebido = numero(reservas.filter((r) => r.status_pagamento === 'pago').reduce((s, r) => s + Number(r.valor_cobrado), 0));
  const porCategoria = { agua: 0, luz: 0, funcionarios: 0, outro: 0 };
  for (const d of despesas) {
    porCategoria[d.categoria] = numero(porCategoria[d.categoria] + Number(d.valor));
  }
  const gastoManutencao = numero(manutencoes.reduce((s, m) => s + Number(m.valor_gasto), 0));
  const gastos = numero(Object.values(porCategoria).reduce((s, v) => s + v, 0) + gastoManutencao);

  return {
    faturamento,
    recebido,
    a_receber: numero(faturamento - recebido),
    total_reservas: reservas.length,
    gasto_agua: porCategoria.agua,
    gasto_luz: porCategoria.luz,
    gasto_profissionais: porCategoria.funcionarios,
    gasto_outros: porCategoria.outro,
    gasto_manutencao: gastoManutencao,
    gastos,
    lucro: numero(faturamento - gastos),
  };
}

// Monta os dados de um relatorio especifico
async function montarRelatorio(tipo, inicio, fim) {
  if (tipo === 'resumo') {
    return calcularResumo(inicio, fim);
  }

  if (tipo === 'faturamento' || tipo === 'ocupacao') {
    const quadras = await db('quadras').orderBy('nome');
    const reservas = await reservasConfirmadas(inicio, fim);
    return quadras
      .map((q) => {
        const daQuadra = reservas.filter((r) => r.quadra_id === q.id);
        const total = daQuadra.reduce((s, r) => s + Number(r.valor_cobrado), 0);
        const pago = daQuadra.filter((r) => r.status_pagamento === 'pago').reduce((s, r) => s + Number(r.valor_cobrado), 0);
        return {
          quadra: q.nome,
          reservas: daQuadra.length,
          horas: numero(daQuadra.reduce((s, r) => s + horasDaReserva(r), 0)),
          avulsas: daQuadra.filter((r) => !r.mensalista_id).length,
          mensalistas: daQuadra.filter((r) => r.mensalista_id).length,
          total: numero(total),
          pago: numero(pago),
          a_receber: numero(total - pago),
        };
      })
      .filter((linha) => linha.reservas > 0 || tipo === 'ocupacao');
  }

  if (tipo === 'mensalistas') {
    const reservas = (await reservasConfirmadas(inicio, fim)).filter((r) => r.mensalista_id);
    return agrupar(reservas, 'mensalista_id', (r) => ({ mensalista: r.nome_mensalista, itens: [] })).map((g) => {
      const total = g.itens.reduce((s, r) => s + Number(r.valor_cobrado), 0);
      const pago = g.itens.filter((r) => r.status_pagamento === 'pago').reduce((s, r) => s + Number(r.valor_cobrado), 0);
      return { mensalista: g.mensalista, reservas: g.itens.length, total: numero(total), pago: numero(pago), a_receber: numero(total - pago) };
    });
  }

  if (tipo === 'reservas') {
    const reservas = await reservasConfirmadas(inicio, fim);
    return reservas.map((r) => ({
      data: r.data,
      horario: `${r.hora_inicio}-${r.hora_fim}`,
      quadra: r.nome_quadra,
      cliente: r.nome_cliente || '-',
      tipo: r.mensalista_id ? 'Mensalista' : 'Avulso',
      valor: numero(r.valor_cobrado),
      pagamento: r.status_pagamento === 'pago' ? 'Pago' : 'Pendente',
    }));
  }

  if (CATEGORIA_DO_TIPO[tipo]) {
    const despesas = await despesasDoPeriodo(inicio, fim).where('categoria', CATEGORIA_DO_TIPO[tipo]);
    return despesas.map((d) => ({ data: d.data, descricao: d.descricao || '-', valor: numero(d.valor), comprovante: Boolean(d.comprovante_url) }));
  }

  if (tipo === 'manutencoes') {
    const manutencoes = await manutencoesDoPeriodo(inicio, fim);
    return manutencoes.map((m) => ({
      quadra: m.nome_quadra,
      periodo: `${m.data_inicio} a ${m.data_fim}`,
      tipo: m.tipo,
      descricao: m.descricao || '-',
      valor: numero(m.valor_gasto),
    }));
  }

  throw new AppError(`Relatorio desconhecido: ${tipo}`, 400);
}

// GET /relatorios/completo?data_inicio=&data_fim=&tipos=resumo,faturamento,... (tipos vazio = todos)
async function completo(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query;
    dataHora.validarData(data_inicio, 'data_inicio');
    dataHora.validarData(data_fim, 'data_fim');
    if (data_inicio > data_fim) {
      throw new AppError('A data inicial deve ser antes da final', 400);
    }

    const pedidos = req.query.tipos ? String(req.query.tipos).split(',').filter(Boolean) : TIPOS;
    const desconhecido = pedidos.find((t) => !TIPOS.includes(t));
    if (desconhecido) {
      throw new AppError(`Relatorio desconhecido: ${desconhecido}`, 400);
    }

    await funcionarioService.gerarDespesasDoMes(); // garante a folha do mes atual antes de somar
    const relatorios = {};
    for (const tipo of TIPOS.filter((t) => pedidos.includes(t))) {
      relatorios[tipo] = await montarRelatorio(tipo, data_inicio, data_fim);
    }

    const estabelecimento = await db('estabelecimentos').where({ id: 1 }).first();
    return res.json({ estabelecimento: estabelecimento?.nome, data_inicio, data_fim, gerado_em: `${dataHora.hoje()} ${dataHora.horaAgora()}`, relatorios });
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { completo, calcularResumo, TIPOS };
