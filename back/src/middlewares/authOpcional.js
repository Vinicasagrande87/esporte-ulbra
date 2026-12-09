// Middleware de autenticacao OPCIONAL: se vier um token valido da equipe, preenche req.usuario
// (igual o middleware "auth"); se nao vier token nenhum, so segue em frente sem erro.
// Usado em rotas publicas que mostram mais detalhes quando quem chama e da equipe
// (ex: a agenda de uma quadra mostra nome/telefone de quem reservou so para a equipe).
const auth = require('./auth');

async function authOpcional(req, res, next) {
  try {
    const payload = auth.lerToken(req);
    if (payload) {
      req.usuario = (await auth.carregarUsuario(payload)) || undefined; // token sem acesso: trata como visitante
    }
    return next();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = authOpcional;
