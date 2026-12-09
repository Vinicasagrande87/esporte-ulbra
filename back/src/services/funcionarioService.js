// Regra de negocio dos funcionarios: gera sozinha a despesa operacional (categoria "funcionarios")
// do mes atual pra cada funcionario ativo, sem precisar lancar na mao. E chamada sempre que o admin
// abre a lista de despesas/relatorios (nao depende de nenhum agendador externo).
const db = require('../db');
const dataHora = require('../utils/dataHora');

// Devolve o primeiro e o ultimo dia do mes atual (em Brasilia), no formato das colunas "data" (YYYY-MM-DD)
function limitesDoMesAtual() {
  const [ano, mes] = dataHora.hoje().split('-').map(Number); // mes 1-indexado
  const doisDigitos = (numero) => String(numero).padStart(2, '0');

  const primeiroDia = `${ano}-${doisDigitos(mes)}-01`;
  const ultimoDiaNumero = new Date(Date.UTC(ano, mes, 0)).getUTCDate(); // dia 0 do mes seguinte = ultimo dia deste mes
  const ultimoDia = `${ano}-${doisDigitos(mes)}-${doisDigitos(ultimoDiaNumero)}`;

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
