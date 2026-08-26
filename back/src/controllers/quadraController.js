// Controller de quadras: CRUD completo, mas listar/ver e liberado para qualquer usuario logado
// e criar/editar/desativar e restrito ao admin (aplicado nas rotas via middleware isAdmin)
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio

// GET /quadras - lista todas as quadras (cliente ve para escolher onde reservar)
async function listar(req, res, next) {
  try {
    const quadras = await db('quadras').orderBy('nome'); // busca todas ordenadas por nome
    return res.json(quadras); // devolve a lista
  } catch (erro) {
    return next(erro);
  }
}

// GET /quadras/:id - detalhe de uma quadra especifica
async function buscar(req, res, next) {
  try {
    const quadra = await db('quadras').where({ id: req.params.id }).first(); // busca pelo id da url
    if (!quadra) {
      throw new AppError('Quadra nao encontrada', 404);
    }
    return res.json(quadra);
  } catch (erro) {
    return next(erro);
  }
}

// POST /quadras - cria uma nova quadra (somente admin)
async function criar(req, res, next) {
  try {
    const { nome, tipo_esporte, valor_hora, descricao, foto_url } = req.body; // dados do formulario

    if (!nome || !tipo_esporte || !valor_hora) {
      throw new AppError('Nome, tipo de esporte e valor por hora sao obrigatorios', 400);
    }

    const [{ id }] = await db('quadras')
      .insert({
        estabelecimento_id: req.usuario.estabelecimento_id || 1, // vincula ao estabelecimento do admin logado
        nome,
        tipo_esporte,
        valor_hora,
        descricao,
        foto_url,
      })
      .returning('id'); // necessario no Postgres para saber o id gerado (SQLite tambem aceita)

    const quadra = await db('quadras').where({ id }).first(); // recarrega a quadra criada
    return res.status(201).json(quadra);
  } catch (erro) {
    return next(erro);
  }
}

// PUT /quadras/:id - atualiza dados de uma quadra existente (somente admin)
async function atualizar(req, res, next) {
  try {
    const { nome, tipo_esporte, valor_hora, descricao, foto_url, ativa } = req.body; // campos editaveis

    const quadra = await db('quadras').where({ id: req.params.id }).first(); // confirma que existe
    if (!quadra) {
      throw new AppError('Quadra nao encontrada', 404);
    }

    await db('quadras').where({ id: req.params.id }).update({
      nome: nome ?? quadra.nome, // mantem o valor atual se nao veio um novo
      tipo_esporte: tipo_esporte ?? quadra.tipo_esporte,
      valor_hora: valor_hora ?? quadra.valor_hora,
      descricao: descricao ?? quadra.descricao,
      foto_url: foto_url ?? quadra.foto_url,
      ativa: ativa ?? quadra.ativa,
      updated_at: db.fn.now(), // marca o momento da atualizacao
    });

    const quadraAtualizada = await db('quadras').where({ id: req.params.id }).first(); // recarrega
    return res.json(quadraAtualizada);
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /quadras/:id - na pratica so desativa a quadra (nunca apaga, para preservar o historico de reservas)
async function desativar(req, res, next) {
  try {
    const quadra = await db('quadras').where({ id: req.params.id }).first(); // confirma que existe
    if (!quadra) {
      throw new AppError('Quadra nao encontrada', 404);
    }

    await db('quadras').where({ id: req.params.id }).update({ ativa: false }); // so marca como inativa
    return res.status(204).send(); // 204 = sucesso sem conteudo de resposta
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes do controller
module.exports = { listar, buscar, criar, atualizar, desativar };
