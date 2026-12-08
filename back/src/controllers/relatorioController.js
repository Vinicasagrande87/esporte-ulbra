// Controller de relatorios: acesso restrito ao admin (aplicado nas rotas via middleware isAdmin)
// Todos os relatorios aceitam data_inicio e data_fim opcionais na query string para filtrar o periodo
const db = require('../db'); // conexao com o banco

// GET /relatorios/faturamento - soma o valor cobrado das reservas, agrupado por quadra
async function faturamento(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query; // periodo opcional informado na url

    let consulta = db('reservas')
      .join('quadras', 'quadras.id', 'reservas.quadra_id') // junta para trazer o nome da quadra
      .where('reservas.status', 'confirmada') // so reserva confirmada pelo admin gera faturamento
      .select('quadras.id as quadra_id', 'quadras.nome as quadra_nome')
      .sum('reservas.valor_cobrado as total_faturado') // soma o valor cobrado
      .count('reservas.id as total_reservas') // conta quantas reservas entraram na soma
      .groupBy('quadras.id', 'quadras.nome'); // um total por quadra

    if (data_inicio) {
      consulta = consulta.andWhere('reservas.data', '>=', data_inicio); // filtra a partir da data
    }
    if (data_fim) {
      consulta = consulta.andWhere('reservas.data', '<=', data_fim); // filtra ate a data
    }

    const resultado = await consulta; // executa a consulta
    return res.json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// GET /relatorios/ocupacao - conta quantas reservas cada quadra teve no periodo
async function ocupacao(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query; // periodo opcional

    let consulta = db('reservas')
      .join('quadras', 'quadras.id', 'reservas.quadra_id')
      .where('reservas.status', 'confirmada') // so conta reserva confirmada (pendente ainda pode ser recusada)
      .select('quadras.id as quadra_id', 'quadras.nome as quadra_nome')
      .count('reservas.id as total_reservas')
      .groupBy('quadras.id', 'quadras.nome');

    if (data_inicio) {
      consulta = consulta.andWhere('reservas.data', '>=', data_inicio);
    }
    if (data_fim) {
      consulta = consulta.andWhere('reservas.data', '<=', data_fim);
    }

    const resultado = await consulta;
    return res.json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// GET /relatorios/manutencoes - soma o valor gasto com manutencao, agrupado por quadra
async function gastoManutencao(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query; // periodo opcional

    let consulta = db('manutencoes')
      .join('quadras', 'quadras.id', 'manutencoes.quadra_id')
      .select('quadras.id as quadra_id', 'quadras.nome as quadra_nome')
      .sum('manutencoes.valor_gasto as total_gasto')
      .count('manutencoes.id as total_manutencoes')
      .groupBy('quadras.id', 'quadras.nome');

    if (data_inicio) {
      consulta = consulta.andWhere('manutencoes.data_inicio', '>=', data_inicio);
    }
    if (data_fim) {
      consulta = consulta.andWhere('manutencoes.data_fim', '<=', data_fim);
    }

    const resultado = await consulta;
    return res.json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// GET /relatorios/gastos-operacionais - soma as despesas (agua, luz, funcionarios...), agrupado por categoria
async function gastoOperacional(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query; // periodo opcional

    let consulta = db('despesas')
      .select('categoria')
      .sum('valor as total_gasto')
      .count('id as total_despesas')
      .groupBy('categoria');

    if (data_inicio) {
      consulta = consulta.andWhere('data', '>=', data_inicio);
    }
    if (data_fim) {
      consulta = consulta.andWhere('data', '<=', data_fim);
    }

    const resultado = await consulta;
    return res.json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

// GET /relatorios/resumo-financeiro - faturamento x gastos (manutencao + operacional) x lucro do periodo,
// visao geral do negocio (nao separada por quadra, ao contrario dos relatorios acima)
async function resumoFinanceiro(req, res, next) {
  try {
    const { data_inicio, data_fim } = req.query; // periodo opcional

    // Soma o faturamento (reservas nao canceladas) no periodo
    let consultaFaturamento = db('reservas').where('status', 'confirmada');
    if (data_inicio) consultaFaturamento = consultaFaturamento.andWhere('data', '>=', data_inicio);
    if (data_fim) consultaFaturamento = consultaFaturamento.andWhere('data', '<=', data_fim);
    const { total_faturado: faturamento } = await consultaFaturamento.sum('valor_cobrado as total_faturado').first();

    // Soma o gasto com manutencao das quadras no periodo
    let consultaManutencao = db('manutencoes');
    if (data_inicio) consultaManutencao = consultaManutencao.andWhere('data_inicio', '>=', data_inicio);
    if (data_fim) consultaManutencao = consultaManutencao.andWhere('data_fim', '<=', data_fim);
    const { total_gasto: gastoManutencaoTotal } = await consultaManutencao.sum('valor_gasto as total_gasto').first();

    // Soma as despesas operacionais (agua, luz, funcionarios, outro) no periodo
    let consultaDespesas = db('despesas');
    if (data_inicio) consultaDespesas = consultaDespesas.andWhere('data', '>=', data_inicio);
    if (data_fim) consultaDespesas = consultaDespesas.andWhere('data', '<=', data_fim);
    const { total_gasto: gastoOperacionalTotal } = await consultaDespesas.sum('valor as total_gasto').first();

    const totalFaturado = Number(faturamento) || 0;
    const totalManutencao = Number(gastoManutencaoTotal) || 0;
    const totalOperacional = Number(gastoOperacionalTotal) || 0;

    return res.json({
      faturamento: totalFaturado,
      gasto_manutencao: totalManutencao,
      gasto_operacional: totalOperacional,
      lucro: Number((totalFaturado - totalManutencao - totalOperacional).toFixed(2)),
    });
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = { faturamento, ocupacao, gastoManutencao, gastoOperacional, resumoFinanceiro };
