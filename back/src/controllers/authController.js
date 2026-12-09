// Controller responsavel por cadastro e login de usuarios
const bcrypt = require('bcryptjs'); // usado para criptografar e comparar senhas
const jwt = require('jsonwebtoken'); // usado para gerar o token de acesso
const db = require('../db'); // conexao com o banco
const AppError = require('../utils/AppError'); // erro de regra de negocio com status HTTP

// Gera o token JWT para um usuario, colocando id/role/estabelecimento no payload
function gerarToken(usuario) {
  return jwt.sign(
    {
      id: usuario.id, // identifica o usuario
      role: usuario.role, // define se e admin ou cliente
      estabelecimento_id: usuario.estabelecimento_id, // para futuro suporte a multiplas unidades
    },
    process.env.JWT_SECRET, // segredo usado para assinar o token
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' } // tempo de expiracao configurado no .env
  );
}

// POST /auth/register - cadastro publico, sempre cria usuario com role "cliente"
// (criar um admin e feito diretamente no banco/seed, nao por essa rota publica)
async function registrar(req, res, next) {
  try {
    const { nome, email, senha, telefone } = req.body; // dados enviados pelo formulario

    if (!nome || !email || !senha || !telefone) {
      // telefone e obrigatorio: e por ele que o admin combina o sinal e confirma a reserva
      throw new AppError('Nome, email, telefone e senha sao obrigatorios', 400); // validacao basica de entrada
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('Email invalido', 400);
    }
    if (String(senha).length < 6) {
      throw new AppError('A senha deve ter pelo menos 6 caracteres', 400); // mesmo minimo exigido no formulario do front
    }

    const existente = await db('usuarios').where({ email }).first(); // verifica se o email ja existe
    if (existente) {
      throw new AppError('Ja existe um usuario com este email', 409); // 409 = conflito
    }

    const senhaHash = await bcrypt.hash(senha, 10); // criptografa a senha antes de salvar

    const [{ id }] = await db('usuarios')
      .insert({
        estabelecimento_id: 1, // unico estabelecimento existente por enquanto
        nome,
        email,
        senha_hash: senhaHash,
        telefone,
        role: 'cliente', // cadastro publico nunca cria admin
      })
      .returning('id'); // necessario no Postgres para saber o id gerado (SQLite tambem aceita)

    const usuario = await db('usuarios').where({ id }).first(); // recarrega o usuario criado
    const token = gerarToken(usuario); // ja loga o usuario automaticamente apos o cadastro

    return res.status(201).json({
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, role: usuario.role },
      token,
    });
  } catch (erro) {
    return next(erro); // repassa o erro para o middleware global de tratamento de erros
  }
}

// POST /auth/login - autentica um usuario existente e devolve o token
async function login(req, res, next) {
  try {
    const { email, senha } = req.body; // credenciais enviadas

    if (!email || !senha) {
      throw new AppError('Email e senha sao obrigatorios', 400);
    }

    const usuario = await db('usuarios').where({ email }).first(); // busca o usuario pelo email
    if (!usuario) {
      throw new AppError('Email ou senha invalidos', 401); // nao informa qual dos dois esta errado
    }

    const senhaValida = await bcrypt.compare(senha, usuario.senha_hash); // compara com o hash salvo
    if (!senhaValida) {
      throw new AppError('Email ou senha invalidos', 401);
    }

    const token = gerarToken(usuario); // gera o token de acesso

    return res.json({
      usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, role: usuario.role },
      token,
    });
  } catch (erro) {
    return next(erro);
  }
}

// Exporta as funcoes para serem usadas nas rotas
module.exports = { registrar, login };
