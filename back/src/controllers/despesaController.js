// Controller de despesas operacionais (agua, luz, funcionarios, outros): acesso restrito ao admin
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio

// GET /despesas - lista despesas, com filtros opcionais de periodo e categoria
async function listar(req, res, next) {
  try {
    const { data_inicio, data_fim, categoria } = req.query; // filtros opcionais

    let consulta = db('despesas');
    if (data_inicio) {
      consulta = consulta.andWhere('data', '>=', data_inicio);
    }
    if (data_fim) {
      consulta = consulta.andWhere('data', '<=', data_fim);
    }
    if (categoria) {
      consulta = consulta.andWhere('categoria', categoria);
    }

    const despesas = await consulta.orderBy('data', 'desc'); // mais recentes primeiro
    return res.json(despesas);
  } catch (erro) {
    return next(erro);
  }
}

// POST /despesas - lanca uma nova despesa operacional
async function criar(req, res, next) {
  try {
    const { categoria, descricao, valor, data } = req.body; // dados do formulario

    if (!categoria || !valor || !data) {
      throw new AppError('categoria, valor e data sao obrigatorios', 400);
    }
    if (!['agua', 'luz', 'funcionarios', 'outro'].includes(categoria)) {
      throw new AppError('categoria deve ser "agua", "luz", "funcionarios" ou "outro"', 400);
    }

    // Se veio um arquivo (multer preenche req.file), monta a URL publica para servir depois
    const comprovanteUrl = req.file ? `/uploads/despesas/${req.file.filename}` : null;

    const [{ id }] = await db('despesas')
      .insert({
        estabelecimento_id: req.usuario.estabelecimento_id || 1, // vincula ao estabelecimento do admin logado
        categoria,
        descricao,
        valor,
        data,
        comprovante_url: comprovanteUrl,
      })
      .returning('id'); // necessario no Postgres para saber o id gerado (SQLite tambem aceita)

    const despesa = await db('despesas').where({ id }).first(); // recarrega a despesa criada
    return res.status(201).json(despesa);
  } catch (erro) {
    return next(erro);
  }
}

// PUT /despesas/:id - atualiza uma despesa lancada
async function atualizar(req, res, next) {
  try {
    const despesa = await db('despesas').where({ id: req.params.id }).first(); // confirma que existe
    if (!despesa) {
      throw new AppError('Despesa nao encontrada', 404);
    }

    const { categoria, descricao, valor, data } = req.body; // campos editaveis
    // Se mandou um arquivo novo, troca o comprovante; senao mantem o que ja estava salvo
    const comprovanteUrl = req.file ? `/uploads/despesas/${req.file.filename}` : despesa.comprovante_url;

    await db('despesas').where({ id: req.params.id }).update({
      categoria: categoria ?? despesa.categoria,
      descricao: descricao ?? despesa.descricao,
      valor: valor ?? despesa.valor,
      data: data ?? despesa.data,
      comprovante_url: comprovanteUrl,
      updated_at: db.fn.now(),
    });

    const despesaAtualizada = await db('despesas').where({ id: req.params.id }).first(); // recarrega
    return res.json(despesaAtualizada);
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /despesas/:id - remove uma despesa lancada por engano
async function remover(req, res, next) {
  try {
    const despesa = await db('despesas').where({ id: req.params.id }).first(); // confirma que existe
    if (!despesa) {
      throw new AppError('Despesa nao encontrada', 404);
    }
    await db('despesas').where({ id: req.params.id }).del(); // apaga o registro
    return res.status(204).send(); // 204 = sucesso sem conteudo
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = { listar, criar, atualizar, remover };
