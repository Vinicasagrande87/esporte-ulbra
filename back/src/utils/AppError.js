// Erro customizado para violacoes de regra de negocio (ex: horario ja ocupado)
// Permite que o controller saiba qual status HTTP devolver so olhando o erro
class AppError extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem); // chama o construtor do Error com a mensagem
    this.status = status; // status HTTP a ser respondido (400 = requisicao invalida, por padrao)
    this.name = 'AppError'; // nome do erro, util em logs
  }
}

// Exporta a classe para ser usada nos services
module.exports = AppError;
