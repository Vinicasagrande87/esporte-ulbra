// Importa a biblioteca que valida e decodifica tokens JWT
const jwt = require('jsonwebtoken');

// Middleware que exige um token JWT valido para acessar a rota
function auth(req, res, next) {
  // Le o cabecalho "Authorization" enviado pelo cliente (formato: "Bearer <token>")
  const cabecalho = req.headers.authorization;

  // Se o cabecalho nao veio, bloqueia a requisicao
  if (!cabecalho) {
    return res.status(401).json({ erro: 'Token nao informado' }); // 401 = nao autenticado
  }

  // Separa a palavra "Bearer" do token propriamente dito
  const [, token] = cabecalho.split(' ');

  // Se por algum motivo nao veio o token depois do "Bearer", bloqueia
  if (!token) {
    return res.status(401).json({ erro: 'Token mal formatado' });
  }

  try {
    // Verifica a assinatura do token usando o segredo do .env e decodifica o payload
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // Guarda os dados do usuario logado na requisicao, para os controllers usarem depois
    req.usuario = {
      id: payload.id, // id do usuario dono do token
      role: payload.role, // papel do usuario: admin ou cliente
      estabelecimento_id: payload.estabelecimento_id, // estabelecimento ao qual pertence
    };

    // Deixa a requisicao seguir para o proximo middleware/controller
    return next();
  } catch (erro) {
    // Token invalido, expirado ou adulterado cai aqui
    return res.status(401).json({ erro: 'Token invalido ou expirado' });
  }
}

// Exporta o middleware para ser usado nas rotas
module.exports = auth;
