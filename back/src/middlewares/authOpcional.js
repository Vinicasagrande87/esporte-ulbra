// Middleware de autenticacao OPCIONAL: se vier um token valido, preenche req.usuario
// (igual o middleware "auth"); se nao vier token nenhum, so segue em frente sem erro.
// Usado em rotas que qualquer visitante pode acessar, mas que se comportam diferente
// quando quem está fazendo a chamada esta logado (ex: reservar sem precisar de conta).
const jwt = require('jsonwebtoken');

function authOpcional(req, res, next) {
  const cabecalho = req.headers.authorization; // "Bearer <token>", se existir

  if (!cabecalho) {
    return next(); // visitante sem login: segue sem req.usuario
  }

  const [, token] = cabecalho.split(' ');
  if (!token) {
    return next(); // cabecalho mal formatado: trata como visitante, nao bloqueia
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET); // valida o token, se veio um
    req.usuario = {
      id: payload.id,
      role: payload.role,
      estabelecimento_id: payload.estabelecimento_id,
    };
  } catch (erro) {
    // token invalido/expirado: trata como visitante sem login em vez de bloquear a requisicao
  }

  return next();
}

module.exports = authOpcional;
