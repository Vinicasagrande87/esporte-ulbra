// Tipo de manutencao registrada
export type TipoManutencao = 'preventiva' | 'corretiva';

// Representa um periodo de manutencao que bloqueia uma quadra na agenda
export interface Manutencao {
  id: number; // identificador unico
  quadra_id: number; // quadra bloqueada
  data_inicio: string; // primeiro dia bloqueado (YYYY-MM-DD)
  data_fim: string; // ultimo dia bloqueado (YYYY-MM-DD)
  tipo: TipoManutencao; // natureza da manutencao
  descricao?: string; // detalhes do que foi/sera feito
  valor_gasto: number; // custo da manutencao
}

// Dados enviados ao criar uma nova manutencao
export interface NovaManutencao {
  quadra_id: number;
  data_inicio: string;
  data_fim: string;
  tipo: TipoManutencao;
  descricao?: string;
  valor_gasto?: number;
}
