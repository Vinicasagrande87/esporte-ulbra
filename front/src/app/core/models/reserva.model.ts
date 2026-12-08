// Situacao da reserva na agenda
export type StatusReserva = 'pendente' | 'confirmada' | 'cancelada';

// Situacao do pagamento (controle manual, sem gateway por enquanto)
export type StatusPagamento = 'pendente' | 'pago';

// Representa uma reserva (avulsa ou gerada por uma recorrencia) na tabela "reservas"
export interface Reserva {
  id: number; // identificador unico
  quadra_id: number; // quadra reservada
  usuario_id: number | null; // cliente dono da reserva (null so em reservas antigas de visitante)
  recorrencia_id: number | null; // preenchido quando a reserva veio de um horario fixo
  nome_visitante?: string | null; // reservas antigas, de quando dava para reservar sem login
  telefone_visitante?: string | null;
  nome_usuario?: string | null; // vem do join com usuarios (admin ve quem reservou)
  telefone_usuario?: string | null;
  email_usuario?: string | null;
  nome_quadra?: string | null; // vem do join com quadras (listagem)
  data: string; // formato YYYY-MM-DD
  hora_inicio: string; // formato HH:mm
  hora_fim: string; // formato HH:mm
  status: StatusReserva; // situacao da reserva
  status_pagamento: StatusPagamento; // situacao do pagamento
  forma_pagamento?: string; // ex: "dinheiro", "pix", "cartao"
  valor_cobrado: number; // valor calculado no momento da criacao
  valor_sinal: number; // valor antecipado a pagar para o admin confirmar (0 = sem sinal)
}

// Dados enviados ao criar uma nova reserva avulsa
export interface NovaReserva {
  quadra_id: number; // quadra a ser reservada
  data: string; // formato YYYY-MM-DD
  hora_inicio: string; // formato HH:mm
  hora_fim: string; // formato HH:mm
  usuario_id?: number; // so preenchido quando o admin reserva em nome de outro usuario
}

// Resposta da consulta de disponibilidade de uma quadra em um dia especifico
export interface Disponibilidade {
  // Reservas que ja ocupam horarios naquele dia. Para reservas de outras pessoas (sem ser admin)
  // a API manda so hora_inicio/hora_fim/status, sem dados pessoais.
  ocupados: (Partial<Reserva> & Pick<Reserva, 'hora_inicio' | 'hora_fim' | 'status'>)[];
  emManutencao: boolean; // true quando o dia inteiro esta bloqueado por manutencao
}
