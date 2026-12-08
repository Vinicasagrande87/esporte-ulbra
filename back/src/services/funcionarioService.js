// Regra de negocio dos funcionarios: gera sozinha a despesa operacional (categoria "funcionarios")
// do mes atual pra cada funcionario ativo, sem precisar lancar na mao. E chamada sempre que o admin
// abre a lista de despesas/relatorios (nao depende de nenhum agendador externo).
const db = require('../db');

// Devolve o primeiro e o ultimo dia do mes atual, no formato usado pelas colunas "data" (YYYY-MM-DD)
function limitesDoMesAtual() {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = hoje.getMonth(); // 0-indexado
  const doisDigitos = (numero) => String(numero).padStart(2, '0');

  const primeiroDia = `${ano}-${doisDigitos(mes + 1)}-01`;
  const ultimoDiaNumero = new Date(ano, mes + 1, 0).getDate(); // dia 0 do mes seguinte = ultimo dia deste mes
  const ultimoDia = `${ano}-${doisDigitos(mes + 1)}-${doisDigitos(ultimoDiaNumero)}`;

  return { primeiroDia, ultimoDia };
}

// Garante que todo funcionario ativo tenha uma despesa lancada no mes atual; idempotente -
// chamar varias vezes no mesmo mes nao duplica (verifica se ja existe antes de inserir)
async function gerarDespesasDoMes() {
  const { primeiroDia, ultimoDia } = limitesDoMesAtual();
  const funcionariosAtivos = await db('funcionarios').where({ ativo: true });

  for (const funcionario of funcionariosAtivos) {
    const jaGerada = await db('despesas')
      .where({ funcionario_id: funcionario.id })
      .andWhere('data', '>=', primeiroDia)
      .andWhere('data', '<=', ultimoDia)
      .first();

    if (!jaGerada) {
      await db('despesas').insert({
        estabelecimento_id: funcionario.estabelecimento_id,
        categoria: 'funcionarios',
        descricao: funcionario.nome,
        valor: funcionario.salario,
        data: primeiroDia,
        funcionario_id: funcionario.id,
      });
    }
  }
}

module.exports = { gerarDespesasDoMes };
