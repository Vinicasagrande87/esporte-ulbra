// Situacao da reserva na agenda
export type StatusReserva = 'pendente' | 'confirmada' | 'cancelada';

// Situacao do pagamento (controle manual, sem gateway por enquanto)
export type StatusPagamento = 'pendente' | 'pago';

// Representa uma reserva (avulsa ou gerada por uma recorrencia) na tabela "reservas"
export interface Reserva {
  id: number; // identificador unico
  quadra_id: number; // quadra reservada
  usuario_id: number | null; // cliente dono da reserva; null = reserva de visitante sem login
  recorrencia_id: number | null; // preenchido quando a reserva veio de um horario fixo
  nome_visitante?: string | null; // preenchidos quando quem reservou nao tinha login
  telefone_visitante?: string | null;
  email_visitante?: string | null;
  endereco_visitante?: string | null;
  data: string; // formato YYYY-MM-DD
  hora_inicio: string; // formato HH:mm
  hora_fim: string; // formato HH:mm
  status: StatusReserva; // situacao da reserva
  status_pagamento: StatusPagamento; // situacao do pagamento
  forma_pagamento?: string; // ex: "dinheiro", "pix", "cartao"
  valor_cobrado: number; // valor calculado no momento da criacao
}

// Dados de contato de quem reserva sem estar logado (regra de negocio: reservar nao exige login)
export interface VisitanteReserva {
  nome: string;
  telefone: string;
  email: string;
  endereco: string;
}

// Dados enviados ao criar uma nova reserva avulsa
export interface NovaReserva {
  quadra_id: number; // quadra a ser reservada
  data: string; // formato YYYY-MM-DD
  hora_inicio: string; // formato HH:mm
  hora_fim: string; // formato HH:mm
  usuario_id?: number; // so preenchido quando o admin reserva em nome de outro usuario
  nome?: string; // dados de contato do visitante, quando nao ha login (ver VisitanteReserva)
  telefone?: string;
  email?: string;
  endereco?: string;
}

// Resposta da consulta de disponibilidade de uma quadra em um dia especifico
export interface Disponibilidade {
  ocupados: Reserva[]; // reservas que ja ocupam horarios naquele dia
  emManutencao: boolean; // true quando o dia inteiro esta bloqueado por manutencao
}
