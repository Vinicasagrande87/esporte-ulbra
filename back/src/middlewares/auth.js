// Middleware que exige um token JWT valido de um usuario da equipe que continue ativo
const jwt = require('jsonwebtoken'); // valida e decodifica tokens JWT
const db = require('../db');

// Le e valida o token do cabecalho "Authorization: Bearer <token>"; devolve o payload ou null
function lerToken(req) {
  const cabecalho = req.headers.authorization;
  if (!cabecalho) {
    return null;
  }
  const [, token] = cabecalho.split(' ');
  if (!token) {
    return null;
  }
  try {
    return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] }); // so aceita o algoritmo que o login usa
  } catch (erro) {
    return null; // token invalido, expirado ou adulterado
  }
}

// Confere no banco que o usuario do token ainda existe e esta ativo: desativar um funcionario ou
// trocar o papel dele vale na hora, sem esperar o token expirar
async function carregarUsuario(payload) {
  const usuario = await db('usuarios').where({ id: payload.id }).first();
  if (!usuario || !usuario.ativo || !['admin', 'funcionario'].includes(usuario.role)) {
    return null;
  }
  return {
    id: usuario.id,
    nome: usuario.nome,
    role: usuario.role, // "admin" (acesso total) ou "funcionario" (so reservas)
    estabelecimento_id: usuario.estabelecimento_id,
  };
}

async function auth(req, res, next) {
  try {
    const payload = lerToken(req);
    if (!payload) {
      return res.status(401).json({ erro: 'Token não informado, inválido ou expirado' }); // 401 = nao autenticado
    }

    const usuario = await carregarUsuario(payload);
    if (!usuario) {
      return res.status(401).json({ erro: 'Usuário sem acesso' });
    }

    req.usuario = usuario; // dados do usuario logado, para os controllers usarem depois
    return next();
  } catch (erro) {
    return next(erro);
  }
}

auth.lerToken = lerToken;
auth.carregarUsuario = carregarUsuario;

module.exports = auth;
