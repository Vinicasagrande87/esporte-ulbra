// Evento: quadras (e o estadio de futebol) reservados pela Ulbra, fora da locacao
export interface Evento {
  id: number;
  nome: string;
  descricao: string | null;
  data_inicio: string; // YYYY-MM-DD
  data_fim: string; // YYYY-MM-DD
  hora_inicio: string | null; // null = dia todo
  hora_fim: string | null;
  estadio: boolean;
  criado_por: string | null;
  quadras: { id: number; nome: string }[];
}

export interface NovoEvento {
  nome: string;
  descricao?: string;
  data_inicio: string;
  data_fim: string;
  dia_todo: boolean;
  hora_inicio?: string;
  hora_fim?: string;
  quadra_ids: number[];
  estadio: boolean;
}
