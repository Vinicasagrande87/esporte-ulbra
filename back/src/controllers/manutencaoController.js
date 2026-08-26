// Controller de manutencoes: acesso restrito ao admin (aplicado nas rotas via middleware isAdmin)
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio

// GET /manutencoes - lista manutencoes, com filtro opcional por quadra
async function listar(req, res, next) {
  try {
    let consulta = db('manutencoes'); // consulta base
    if (req.query.quadra_id) {
      consulta = consulta.where('quadra_id', req.query.quadra_id); // filtro opcional por quadra
    }
    const manutencoes = await consulta.orderBy('data_inicio', 'desc'); // mais recentes primeiro
    return res.json(manutencoes);
  } catch (erro) {
    return next(erro);
  }
}

// POST /manutencoes - agenda uma manutencao, bloqueando a quadra no periodo informado
// Regra de negocio: nao apagamos/cancelamos reservas automaticamente; avisamos o admin
// quais reservas ja confirmadas caem dentro do periodo, para ele decidir o que fazer.
async function criar(req, res, next) {
  try {
    const { quadra_id, data_inicio, data_fim, tipo, descricao, valor_gasto } = req.body; // dados do formulario

    if (!quadra_id || !data_inicio || !data_fim || !tipo) {
      throw new AppError('quadra_id, data_inicio, data_fim e tipo sao obrigatorios', 400);
    }
    if (!['preventiva', 'corretiva'].includes(tipo)) {
      throw new AppError('tipo deve ser "preventiva" ou "corretiva"', 400);
    }
    if (data_inicio > data_fim) {
      throw new AppError('data_inicio nao pode ser depois de data_fim', 400);
    }

    const [{ id }] = await db('manutencoes')
      .insert({
        quadra_id,
        data_inicio,
        data_fim,
        tipo,
        descricao,
        valor_gasto: valor_gasto || 0, // custo pode ser lancado depois, comeca zerado
      })
      .returning('id'); // necessario no Postgres para saber o id gerado (SQLite tambem aceita)

    const manutencao = await db('manutencoes').where({ id }).first(); // recarrega a manutencao criada

    // Busca reservas que ja existiam nesse periodo, para o admin saber que precisa remarcar/avisar o cliente
    const reservasAfetadas = await db('reservas')
      .where({ quadra_id })
      .andWhere('status', '!=', 'cancelada')
      .andWhere('data', '>=', data_inicio)
      .andWhere('data', '<=', data_fim);

    return res.status(201).json({ manutencao, reservas_afetadas: reservasAfetadas });
  } catch (erro) {
    return next(erro);
  }
}

// PUT /manutencoes/:id - atualiza dados de uma manutencao (ex: lancar o valor gasto ao concluir)
async function atualizar(req, res, next) {
  try {
    const manutencao = await db('manutencoes').where({ id: req.params.id }).first(); // confirma que existe
    if (!manutencao) {
      throw new AppError('Manutencao nao encontrada', 404);
    }

    const { data_inicio, data_fim, tipo, descricao, valor_gasto } = req.body; // campos editaveis

    await db('manutencoes').where({ id: req.params.id }).update({
      data_inicio: data_inicio ?? manutencao.data_inicio,
      data_fim: data_fim ?? manutencao.data_fim,
      tipo: tipo ?? manutencao.tipo,
      descricao: descricao ?? manutencao.descricao,
      valor_gasto: valor_gasto ?? manutencao.valor_gasto,
      updated_at: db.fn.now(),
    });

    const manutencaoAtualizada = await db('manutencoes').where({ id: req.params.id }).first(); // recarrega
    return res.json(manutencaoAtualizada);
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /manutencoes/:id - remove um agendamento de manutencao (ex: cadastrado por engano)
async function remover(req, res, next) {
  try {
    const manutencao = await db('manutencoes').where({ id: req.params.id }).first(); // confirma que existe
    if (!manutencao) {
      throw new AppError('Manutencao nao encontrada', 404);
    }
    await db('manutencoes').where({ id: req.params.id }).del(); // apaga o registro
    return res.status(204).send(); // 204 = sucesso sem conteudo
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = { listar, criar, atualizar, remover };
