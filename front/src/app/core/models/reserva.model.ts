// Situacao da reserva na agenda
export type StatusReserva = 'pendente' | 'confirmada' | 'cancelada';

// Situacao do pagamento (controle manual, sem gateway)
export type StatusPagamento = 'pendente' | 'pago';

// Reserva completa, como a equipe ve (com o nome/telefone do cliente avulso ou do mensalista)
export interface Reserva {
  id: number;
  quadra_id: number;
  mensalista_id: number | null; // preenchido = reserva de mensalista
  nome_visitante: string | null; // cliente avulso
  telefone_visitante: string | null;
  nome_cliente: string | null; // avulso ou mensalista, ja resolvido pela API
  telefone_cliente: string | null;
  nome_quadra: string | null;
  tipo_esporte?: string | null;
  data: string; // YYYY-MM-DD
  hora_inicio: string; // HH:mm
  hora_fim: string; // HH:mm
  status: StatusReserva;
  status_pagamento: StatusPagamento;
  forma_pagamento?: string | null;
  valor_cobrado: number;
  valor_sinal: number;
  codigo: string | null; // link de acompanhamento do cliente
  motivo_cancelamento?: string | null;
  observacao?: string | null;
  created_at?: string;
}

// O que o cliente avulso ve da propria reserva (pelo link /reserva/:codigo)
export interface ReservaPublica {
  codigo: string;
  nome_quadra: string;
  tipo_esporte: string;
  nome_cliente: string;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  status: StatusReserva;
  motivo_cancelamento: string | null;
  valor_cobrado: number;
  valor_sinal: number;
}

// Pedido de reserva feito pelo site
export interface NovaReservaPublica {
  quadra_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  nome: string;
  telefone: string;
}

// Reserva lancada pela equipe: avulsa (nome/telefone) ou de mensalista
export interface NovaReservaEquipe {
  quadra_id: number;
  data: string;
  hora_inicio: string;
  hora_fim: string;
  nome?: string;
  telefone?: string;
  mensalista_id?: number | null;
  valor_cobrado?: number | null; // vazio = calcula pela tabela de precos
  observacao?: string;
}

// Um horario de 1h na grade de um dia
export interface SlotHorario {
  hora_inicio: string;
  hora_fim: string;
  valor: number;
  passado: boolean;
  livre?: boolean; // so na disponibilidade publica
  status?: StatusReserva | 'evento' | null;
  reserva?: Reserva | null; // so para a equipe
  evento?: { id: number; nome: string } | null; // horario reservado para um evento da Ulbra
}

// Resposta da disponibilidade de uma quadra num dia
export interface Disponibilidade {
  aberto: boolean;
  abertura: string | null;
  fechamento: string | null;
  motivo: string | null; // por que esta fechado (feriado, manutencao...)
  emManutencao: boolean;
  slots: SlotHorario[];
}

// Uma coluna (quadra) da agenda em grade da equipe
export interface ColunaAgenda {
  quadra: { id: number; nome: string; tipo_esporte: string };
  aberto: boolean;
  abertura: string | null;
  fechamento: string | null;
  motivo: string | null;
  slots: SlotHorario[];
  reservas: Reserva[];
}

export interface AgendaDia {
  data: string;
  colunas: ColunaAgenda[];
}

// Resultado da reserva de varias datas de um mensalista
export interface ResultadoLote {
  criadas: Reserva[];
  puladas: { data: string; motivo: string }[];
}
