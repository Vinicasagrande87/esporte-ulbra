// Controller da equipe (admin): cria logins de funcionarios (so reservas) e de outros admins,
// troca papel, redefine senha e desativa. Nunca apaga: o historico continua mostrando quem fez o que.
const bcrypt = require('bcryptjs');
const db = require('../db');
const AppError = require('../utils/AppError');
const historicoService = require('../services/historicoService');

const PAPEIS = ['admin', 'funcionario'];
const NOME_PAPEL = { admin: 'administrador', funcionario: 'funcionario' };

function semSenha(usuario) {
  const { senha_hash, ...resto } = usuario;
  return resto;
}

function validarSenha(senha) {
  if (!senha || String(senha).length < 8) {
    throw new AppError('A senha deve ter pelo menos 8 caracteres', 400);
  }
}

// GET /usuarios - equipe cadastrada
async function listar(req, res, next) {
  try {
    const usuarios = await db('usuarios')
      .whereIn('role', PAPEIS)
      .orderBy([{ column: 'ativo', order: 'desc' }, { column: 'nome' }]);
    return res.json(usuarios.map(semSenha));
  } catch (erro) {
    return next(erro);
  }
}

// POST /usuarios - { nome, email, senha, role }
async function criar(req, res, next) {
  try {
    const { nome, senha, role = 'funcionario' } = req.body;
    const email = String(req.body.email || '').trim().toLowerCase();

    if (!nome || String(nome).trim().length < 2) {
      throw new AppError('Informe o nome', 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('Email invalido', 400);
    }
    validarSenha(senha);
    if (!PAPEIS.includes(role)) {
      throw new AppError('Papel deve ser "admin" ou "funcionario"', 400);
    }
    if (await db('usuarios').where({ email }).first()) {
      throw new AppError('Ja existe um usuario com este email', 409);
    }

    const [{ id }] = await db('usuarios')
      .insert({
        estabelecimento_id: req.usuario.estabelecimento_id || 1,
        nome: String(nome).trim(),
        email,
        senha_hash: await bcrypt.hash(senha, 10),
        role,
        ativo: true,
      })
      .returning('id');

    await historicoService.registrar(db, req.usuario, 'usuario.criado', `Criou o login de ${NOME_PAPEL[role]} de ${String(nome).trim()} (${email})`);
    return res.status(201).json(semSenha(await db('usuarios').where({ id }).first()));
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /usuarios/:id - { nome?, role?, ativo?, senha? }
async function atualizar(req, res, next) {
  try {
    const usuario = await db('usuarios').where({ id: req.params.id }).first();
    if (!usuario || !PAPEIS.includes(usuario.role)) {
      throw new AppError('Usuario nao encontrado', 404);
    }

    const { nome, role, ativo, senha } = req.body;
    const ehProprio = usuario.id === req.usuario.id;
    if (ehProprio && (ativo === false || (role && role !== 'admin'))) {
      throw new AppError('Voce nao pode desativar nem rebaixar o seu proprio acesso', 400);
    }
    if (role && !PAPEIS.includes(role)) {
      throw new AppError('Papel deve ser "admin" ou "funcionario"', 400);
    }

    const atualizacao = { updated_at: db.fn.now() };
    const mudancas = [];
    if (nome && String(nome).trim() !== usuario.nome) {
      atualizacao.nome = String(nome).trim();
      mudancas.push('nome');
    }
    if (role && role !== usuario.role) {
      atualizacao.role = role;
      mudancas.push(`papel para ${NOME_PAPEL[role]}`);
    }
    if (ativo !== undefined && Boolean(ativo) !== Boolean(usuario.ativo)) {
      atualizacao.ativo = Boolean(ativo);
      mudancas.push(ativo ? 'reativou o acesso' : 'desativou o acesso');
    }
    if (senha) {
      validarSenha(senha);
      atualizacao.senha_hash = await bcrypt.hash(senha, 10);
      mudancas.push('redefiniu a senha');
    }

    // Nao deixa o sistema ficar sem nenhum admin ativo
    const vaiDeixarDeSerAdminAtivo =
      usuario.role === 'admin' && usuario.ativo && (atualizacao.role === 'funcionario' || atualizacao.ativo === false);
    if (vaiDeixarDeSerAdminAtivo) {
      const { total } = await db('usuarios').where({ role: 'admin', ativo: true }).count('id as total').first();
      if (Number(total) <= 1) {
        throw new AppError('E preciso manter pelo menos um administrador ativo', 400);
      }
    }

    if (mudancas.length) {
      await db('usuarios').where({ id: usuario.id }).update(atualizacao);
      await historicoService.registrar(db, req.usuario, 'usuario.alterado', `Alterou o login de ${usuario.nome}: ${mudancas.join(', ')}`);
    }
    return res.json(semSenha(await db('usuarios').where({ id: usuario.id }).first()));
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { listar, criar, atualizar };
