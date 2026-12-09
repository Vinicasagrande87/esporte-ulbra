// Controller de login. So a equipe (admin e funcionarios) tem conta: o cliente avulso reserva
// informando nome e telefone, e o mensalista e cadastrado pela equipe. Contas novas sao criadas
// pelo admin na tela de equipe (usuarioController), nunca por cadastro publico.
const bcrypt = require('bcryptjs'); // compara a senha com o hash salvo
const jwt = require('jsonwebtoken'); // gera o token de acesso
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio com status HTTP
const tentativas = require('../middlewares/limiteTentativas'); // trava contra chute de senha

// Travas contra chute de senha (todas contam so os ERROS, numa janela de 15 minutos):
// - email + IP (5 erros): quem esta errando a senha daquele email, daquele lugar, fica bloqueado.
//   Nao e so por email para que alguem que saiba o email da equipe nao consiga, errando de proposito,
//   deixar o dono da conta sem acesso: de outro lugar (outro IP) ele continua entrando.
// - IP (20 erros): protege contra quem, do mesmo lugar, testa muitos emails diferentes.
// - email geral (50 erros, de qualquer IP): protege contra ataque distribuido em muitos IPs mirando
//   uma conta so. E bem mais alto que a trava email + IP para um ataque comum nao travar o dono.
const JANELA_LOGIN_MIN = 15;
const MAX_ERROS_EMAIL_IP = 5;
const MAX_ERROS_POR_IP = 20;
const MAX_ERROS_EMAIL_GERAL = 50;

// Gera o token JWT para um usuario, colocando id/role/estabelecimento no payload
function gerarToken(usuario) {
  return jwt.sign(
    {
      id: usuario.id,
      role: usuario.role, // "admin" ou "funcionario"
      estabelecimento_id: usuario.estabelecimento_id,
    },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

// Dados do usuario devolvidos ao front (nunca o hash da senha)
function dadosPublicos(usuario) {
  return { id: usuario.id, nome: usuario.nome, email: usuario.email, role: usuario.role };
}

// POST /auth/login - autentica um usuario da equipe e devolve o token
async function login(req, res, next) {
  try {
    const { email, senha } = req.body;

    if (!email || !senha || typeof email !== 'string' || typeof senha !== 'string' || senha.length > 200) {
      throw new AppError('Email e senha são obrigatórios', 400);
    }

    const emailNormalizado = String(email).trim().toLowerCase().slice(0, 200);
    const ip = tentativas.ipDoCliente(req);
    const chaveEmailIp = `login:${emailNormalizado}:${ip}`;
    const chaveIp = `login-ip:${ip}`;
    const chaveEmailGeral = `login-email:${emailNormalizado}`;
    if (
      (await tentativas.contar(chaveEmailIp, JANELA_LOGIN_MIN)) >= MAX_ERROS_EMAIL_IP ||
      (await tentativas.contar(chaveIp, JANELA_LOGIN_MIN)) >= MAX_ERROS_POR_IP ||
      (await tentativas.contar(chaveEmailGeral, JANELA_LOGIN_MIN)) >= MAX_ERROS_EMAIL_GERAL
    ) {
      res.set('Retry-After', String(JANELA_LOGIN_MIN * 60));
      throw new AppError('Muitas tentativas de login. Aguarde 15 minutos e tente de novo.', 429);
    }

    const usuario = await db('usuarios').where({ email: emailNormalizado }).first();
    // Mesma mensagem para email inexistente, senha errada ou conta sem acesso: nao revela qual foi
    const senhaValida = usuario ? await bcrypt.compare(senha, usuario.senha_hash) : false;
    if (!usuario || !senhaValida || !usuario.ativo || !['admin', 'funcionario'].includes(usuario.role)) {
      await tentativas.registrar(chaveEmailIp);
      await tentativas.registrar(chaveIp);
      await tentativas.registrar(chaveEmailGeral);
      throw new AppError('Email ou senha inválidos', 401);
    }
    // Acertou: zera so os erros deste email neste IP. A trava por IP e a geral do email continuam
    // contando, senao um atacante com uma conta propria poderia "limpar" os contadores acertando a senha dela.
    await tentativas.limpar(chaveEmailIp);

    return res.json({ usuario: dadosPublicos(usuario), token: gerarToken(usuario) });
  } catch (erro) {
    return next(erro);
  }
}

// GET /auth/eu - dados atualizados do usuario logado (o front usa para saber o papel atual)
async function eu(req, res, next) {
  try {
    const usuario = await db('usuarios').where({ id: req.usuario.id }).first();
    return res.json(dadosPublicos(usuario));
  } catch (erro) {
    return next(erro);
  }
}

// PATCH /auth/senha - o proprio usuario troca a senha (precisa informar a atual)
async function trocarSenha(req, res, next) {
  try {
    const { senha_atual, nova_senha } = req.body;
    if (!senha_atual || !nova_senha) {
      throw new AppError('Informe a senha atual e a nova senha', 400);
    }
    if (String(nova_senha).length < 8) {
      throw new AppError('A nova senha deve ter pelo menos 8 caracteres', 400);
    }

    const usuario = await db('usuarios').where({ id: req.usuario.id }).first();
    if (!(await bcrypt.compare(senha_atual, usuario.senha_hash))) {
      throw new AppError('Senha atual incorreta', 400);
    }

    await db('usuarios')
      .where({ id: usuario.id })
      .update({ senha_hash: await bcrypt.hash(nova_senha, 10), updated_at: db.fn.now() });
    return res.json({ ok: true });
  } catch (erro) {
    return next(erro);
  }
}

module.exports = { login, eu, trocarSenha };
