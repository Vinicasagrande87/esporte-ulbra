// Controller das configuracoes do estabelecimento ligadas a reserva: % do sinal antecipado e chave Pix
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio

// Le a configuracao do estabelecimento do usuario logado (hoje sempre o id 1)
async function buscarConfiguracao(estabelecimentoId) {
  const estabelecimento = await db('estabelecimentos').where({ id: estabelecimentoId }).first();
  if (!estabelecimento) {
    throw new AppError('Estabelecimento nao encontrado', 404);
  }
  return {
    percentual_sinal: Number(estabelecimento.percentual_sinal ?? 0),
    chave_pix: estabelecimento.chave_pix ?? null,
  };
}

// GET /configuracao - qualquer usuario logado (o cliente precisa ver o % e a chave Pix para pagar o sinal)
async function obter(req, res, next) {
  try {
    return res.json(await buscarConfiguracao(req.usuario.estabelecimento_id || 1));
  } catch (erro) {
    return next(erro);
  }
}

// PUT /configuracao - admin altera o % do sinal e a chave Pix
// O novo % so vale para reservas criadas daqui pra frente (o sinal fica gravado em cada reserva)
async function atualizar(req, res, next) {
  try {
    const { percentual_sinal, chave_pix } = req.body;
    const percentual = Number(percentual_sinal);

    if (percentual_sinal == null || Number.isNaN(percentual) || percentual < 0 || percentual > 100) {
      throw new AppError('percentual_sinal deve ser um numero entre 0 e 100', 400);
    }

    const estabelecimentoId = req.usuario.estabelecimento_id || 1;
    await db('estabelecimentos')
      .where({ id: estabelecimentoId })
      .update({ percentual_sinal: percentual, chave_pix: chave_pix?.trim() || null });

    return res.json(await buscarConfiguracao(estabelecimentoId));
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { obter, atualizar };
