// Representa o "molde" de uma reserva fixa semanal (ex: toda terca as 20h)
export interface Recorrencia {
  id: number; // identificador unico
  quadra_id: number; // quadra reservada toda semana
  usuario_id: number; // cliente dono do horario fixo
  dia_semana: number; // 0 = domingo ... 6 = sabado
  hora_inicio: string; // formato HH:mm
  hora_fim: string; // formato HH:mm
  data_inicio: string; // a partir de qual data (YYYY-MM-DD)
  data_fim: string | null; // ate qual data (null = por tempo indeterminado)
  ativa: boolean | number; // sqlite guarda booleano como 0/1
}

// Dados enviados ao criar uma nova recorrencia
export interface NovaRecorrencia {
  quadra_id: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
  data_inicio: string;
  data_fim?: string; // opcional: omitir = recorrencia por tempo indeterminado
  usuario_id?: number; // so preenchido quando o admin cadastra em nome de outro usuario
}
