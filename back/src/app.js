// Monta a aplicacao Express (sem iniciar o servidor HTTP).
// Fica separado do server.js para que os testes possam importar o "app" e usar
// o supertest sem precisar abrir uma porta de rede de verdade.
const path = require('path'); // monta o caminho absoluto da pasta de uploads
const express = require('express'); // framework web
const cors = require('cors'); // libera chamadas vindas do front (Angular/Ionic) rodando em outra porta
const rotas = require('./routes'); // todas as rotas da API agrupadas

const app = express(); // cria a instancia da aplicacao

// CORS: se CORS_ORIGIN estiver definido (ex: "https://meu-front.vercel.app", varios separados por virgula),
// so essas origens podem chamar a API pelo navegador; sem a variavel, libera todas (dev local)
const origensPermitidas = process.env.CORS_ORIGIN?.split(',').map((origem) => origem.trim()).filter(Boolean);
app.use(cors(origensPermitidas?.length ? { origin: origensPermitidas } : undefined));
app.use(express.json()); // faz o parse automatico do corpo das requisicoes em JSON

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

// Serve os comprovantes de despesa (PDF/foto da conta) enviados via upload
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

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
