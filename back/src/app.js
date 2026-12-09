// Monta a aplicacao Express (sem iniciar o servidor HTTP).
// Fica separado do server.js para que os testes possam importar o "app" e usar
// o supertest sem precisar abrir uma porta de rede de verdade.
const path = require('path'); // monta o caminho absoluto da pasta de uploads
const express = require('express'); // framework web
const cors = require('cors'); // libera chamadas vindas do front (Angular/Ionic) rodando em outra porta
const helmet = require('helmet'); // cabecalhos de seguranca HTTP
const auth = require('./middlewares/auth');
const isAdmin = require('./middlewares/isAdmin');
const rotas = require('./routes'); // todas as rotas da API agrupadas

const app = express(); // cria a instancia da aplicacao

// Cabecalhos de seguranca (HSTS, nosniff, sem embutir a API em outro site, etc.) e sem o
// cabecalho "X-Powered-By: Express", que so ajudaria um atacante a saber o que roda aqui
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));

// CORS: so o site oficial chama a API pelo navegador. CORS_ORIGIN (varias separadas por virgula)
// substitui a lista; em producao, sem a variavel, vale a lista abaixo; em dev local libera todas.
const ORIGENS_PRODUCAO = [
  'https://esporte-ulbra.vercel.app',
  'https://esporte-ulbra-casagrande1.vercel.app',
  'https://front-flax-seven.vercel.app',
  'https://esporte.ulbra.br',
];
const origensDaVariavel = process.env.CORS_ORIGIN?.split(',').map((origem) => origem.trim()).filter(Boolean);
const origensPermitidas = origensDaVariavel?.length ? origensDaVariavel : process.env.VERCEL ? ORIGENS_PRODUCAO : null;
app.use(cors(origensPermitidas ? { origin: origensPermitidas } : undefined));
app.use(express.json({ limit: '100kb' })); // parse do JSON, recusando corpos gigantes

// Na Vercel, aplica as migrations pendentes antes da primeira requisicao de cada instancia: assim
// um deploy com mudanca de banco nao depende de ninguem rodar "npm run migrate" a mao. O knex usa
// uma tabela de trava, entao duas instancias subindo juntas nao aplicam a mesma migration duas vezes.
if (process.env.VERCEL) {
  const db = require('./db');
  let migracao = null;
  app.use(async (req, res, next) => {
    try {
      migracao = migracao || db.migrate.latest();
      await migracao;
      return next();
    } catch (erro) {
      migracao = null; // tenta de novo na proxima requisicao
      console.error('Falha ao aplicar migrations', erro);
      return res.status(503).json({ erro: 'Serviço temporariamente indisponível' });
    }
  });
}

// Comprovantes de despesa (PDF/foto da conta): so o admin logado consegue abrir
const comprovantes = express.static(path.join(__dirname, '../uploads'), { dotfiles: 'deny', index: false });
app.use('/uploads', auth, isAdmin, comprovantes);
app.use('/api/uploads', auth, isAdmin, comprovantes); // mesmo conteudo; por aqui o front manda o token sozinho

app.use('/api', rotas); // todas as rotas da API ficam sob o prefixo /api

// Rota simples de verificacao de saude da API (util para monitoramento)
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Middleware de tratamento de erros: fica sempre por ultimo
// Qualquer erro passado via next(erro) nos controllers cai aqui
app.use((erro, req, res, next) => {
  const status = erro.status || 500; // usa o status do AppError, ou 500 (erro interno) por padrao
  const mensagem = erro.status ? erro.message : 'Erro interno no servidor'; // esconde detalhes de erros inesperados
  if (!erro.status) {
    console.error(erro); // loga o erro completo no servidor quando nao era esperado
  }
  res.status(status).json({ erro: mensagem }); // resposta padronizada de erro
});

module.exports = app; // exporta a aplicacao configurada
