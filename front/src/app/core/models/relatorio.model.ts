// Uma linha de relatorio agregado por quadra (faturamento, ocupacao ou gasto com manutencao)
export interface RelatorioPorQuadra {
  quadra_id: number; // quadra a que a linha se refere
  quadra_nome: string; // nome da quadra, para exibir direto na tabela
  total_faturado?: number; // presente no relatorio de faturamento
  total_reservas?: number; // presente nos relatorios de faturamento e ocupacao
  total_gasto?: number; // presente no relatorio de manutencao
  total_manutencoes?: number; // presente no relatorio de manutencao
}

// Uma linha do relatorio de gastos operacionais, agrupada por categoria (agua, luz, funcionarios...)
export interface RelatorioPorCategoria {
  categoria: string;
  total_gasto: number;
  total_despesas: number;
}

// Resumo financeiro do periodo: visao geral do negocio, nao separada por quadra
export interface ResumoFinanceiro {
  faturamento: number;
  gasto_manutencao: number;
  gasto_operacional: number;
  lucro: number;
}
