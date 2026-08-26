// Ponto de entrada usado pela Vercel: ela trata este arquivo como uma funcao serverless.
// So reaproveita o app Express ja configurado (rotas, middlewares) - sem chamar app.listen(),
// que so faz sentido rodando servidor de verdade (ver server.js, usado fora da Vercel).
module.exports = require('../src/app');
