// Controller das configuracoes do estabelecimento: % do sinal, chave Pix, WhatsApp do complexo e
// em quantas horas uma reserva pendente expira sem confirmacao
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio
const historicoService = require('../services/historicoService');

const ESTABELECIMENTO_ID = 1; // unico estabelecimento por enquanto

async function buscarConfiguracao() {
  const estabelecimento = await db('estabelecimentos').where({ id: ESTABELECIMENTO_ID }).first();
  if (!estabelecimento) {
    throw new AppError('Estabelecimento nao encontrado', 404);
  }
  return {
    nome: estabelecimento.nome,
    percentual_sinal: Number(estabelecimento.percentual_sinal ?? 0),
    chave_pix: estabelecimento.chave_pix ?? null,
    whatsapp: estabelecimento.whatsapp ?? null,
    horas_expiracao_pendente: Number(estabelecimento.horas_expiracao_pendente ?? 0),
  };
}

// GET /configuracao - publica: o cliente precisa do % do sinal, da chave Pix e do WhatsApp
async function obter(req, res, next) {
  try {
    return res.json(await buscarConfiguracao());
  } catch (erro) {
    return next(erro);
  }
}

// PUT /configuracao - admin altera (o novo % so vale para reservas criadas daqui pra frente)
async function atualizar(req, res, next) {
  try {
    const { percentual_sinal, chave_pix, whatsapp, horas_expiracao_pendente } = req.body;

    const percentual = Number(percentual_sinal);
    if (percentual_sinal == null || Number.isNaN(percentual) || percentual < 0 || percentual > 100) {
      throw new AppError('percentual_sinal deve ser um numero entre 0 e 100', 400);
    }
    const horas = Number(horas_expiracao_pendente ?? 0);
    if (!Number.isInteger(horas) || horas < 0 || horas > 720) {
      throw new AppError('horas_expiracao_pendente deve ser um numero inteiro entre 0 e 720', 400);
    }
    const whatsappDigitos = whatsapp ? String(whatsapp).replace(/\D/g, '') : '';
    if (whatsappDigitos && (whatsappDigitos.length < 10 || whatsappDigitos.length > 13)) {
      throw new AppError('WhatsApp deve ter DDD e numero (ex: 51 99999-9999)', 400);
    }

    await db('estabelecimentos').where({ id: ESTABELECIMENTO_ID }).update({
      percentual_sinal: percentual,
      chave_pix: chave_pix?.trim() || null,
      whatsapp: whatsappDigitos || null,
      horas_expiracao_pendente: horas,
    });

    const config = await buscarConfiguracao();
    await historicoService.registrar(
      db,
      req.usuario,
      'configuracao.alterada',
      `Alterou as configuracoes: sinal ${config.percentual_sinal}%, Pix ${config.chave_pix || '-'}, WhatsApp ${config.whatsapp || '-'}, pendente expira em ${config.horas_expiracao_pendente || 'nunca'}${config.horas_expiracao_pendente ? 'h' : ''}`
    );
    return res.json(config);
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { obter, atualizar };
