// Controller de funcionarios: cadastro do custo fixo mensal (nome + salario). A despesa em si
// e gerada sozinha pelo funcionarioService, esse controller so cuida do cadastro. Acesso restrito
// ao admin (aplicado nas rotas via middleware isAdmin)
const db = require('../db');
const AppError = require('../utils/AppError');

// GET /funcionarios - lista todos (ativos e inativos, pra manter o historico visivel)
async function listar(req, res, next) {
  try {
    const funcionarios = await db('funcionarios').orderBy('nome');
    return res.json(funcionarios);
  } catch (erro) {
    return next(erro);
  }
}

// POST /funcionarios - cadastra um novo funcionario
async function criar(req, res, next) {
  try {
    const { nome, salario } = req.body;

    if (!nome || !salario) {
      throw new AppError('Nome e salario sao obrigatorios', 400);
    }

    const [{ id }] = await db('funcionarios')
      .insert({
        estabelecimento_id: req.usuario.estabelecimento_id || 1,
        nome,
        salario,
      })
      .returning('id');

    const funcionario = await db('funcionarios').where({ id }).first();
    return res.status(201).json(funcionario);
  } catch (erro) {
    return next(erro);
  }
}

// PUT /funcionarios/:id - edita nome, salario e/ou situacao (ativo/inativo)
async function atualizar(req, res, next) {
  try {
    const funcionario = await db('funcionarios').where({ id: req.params.id }).first();
    if (!funcionario) {
      throw new AppError('Funcionario nao encontrado', 404);
    }

    const { nome, salario, ativo } = req.body;
    await db('funcionarios')
      .where({ id: req.params.id })
      .update({
        nome: nome ?? funcionario.nome,
        salario: salario ?? funcionario.salario,
        ativo: ativo ?? funcionario.ativo,
        updated_at: db.fn.now(),
      });

    const funcionarioAtualizado = await db('funcionarios').where({ id: req.params.id }).first();
    return res.json(funcionarioAtualizado);
  } catch (erro) {
    return next(erro);
  }
}

// DELETE /funcionarios/:id - so desativa (nunca apaga, pra preservar as despesas ja geradas)
async function desativar(req, res, next) {
  try {
    const funcionario = await db('funcionarios').where({ id: req.params.id }).first();
    if (!funcionario) {
      throw new AppError('Funcionario nao encontrado', 404);
    }

    await db('funcionarios').where({ id: req.params.id }).update({ ativo: false });
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, criar, atualizar, desativar };
