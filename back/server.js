// Ponto de entrada da API: sobe o servidor HTTP de verdade
require('dotenv').config(); // carrega as variaveis do .env antes de tudo

const app = require('./src/app'); // aplicacao Express ja configurada com rotas e middlewares

const porta = process.env.PORT || 3000; // porta configuravel via .env, com fallback para 3000

// Inicia o servidor e fica escutando conexoes na porta definida
app.listen(porta, () => {
  console.log(`API rodando em http://localhost:${porta}`); // log de confirmacao para o desenvolvedor
});
