// Tipos das telas de gestao da equipe: mensalistas, horarios, precos, equipe, historico e painel
import { Reserva } from './reserva.model';

export interface Mensalista {
  id: number;
  nome: string;
  telefone: string;
  observacao: string | null;
  ativo: boolean | number;
  // presentes quando a lista e pedida com ?mes=YYYY-MM
  reservas_mes?: number;
  total_mes?: number;
  pago_mes?: number;
  a_receber_mes?: number;
}

// Horario semanal de uma quadra (sem linha no dia = fechado)
export interface HorarioSemanal {
  id: number;
  quadra_id: number;
  dia_semana: number; // 0 = domingo ... 6 = sabado
  hora_abertura: string;
  hora_fechamento: string;
}

// Um dia na tela de edicao do horario semanal
export interface DiaHorario {
  dia_semana: number;
  aberto: boolean;
  hora_abertura: string;
  hora_fechamento: string;
}

// Excecao por data: dia fechado ou com horario diferente
export interface ExcecaoHorario {
  id: number;
  quadra_id: number | null; // null = todas as quadras
  nome_quadra?: string | null;
  data: string;
  fechado: boolean | number;
  hora_abertura: string | null;
  hora_fechamento: string | null;
  motivo: string | null;
}

export interface FaixaPreco {
  id: number;
  quadra_id: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fim: string;
  valor_hora: number;
}

export type Papel = 'admin' | 'funcionario';

export interface UsuarioEquipe {
  id: number;
  nome: string;
  email: string;
  role: Papel;
  ativo: boolean | number;
}

export interface RegistroHistorico {
  id: number;
  usuario_nome: string | null; // null = site/sistema
  acao: string;
  descricao: string;
  created_at: string;
}

// Profissional da folha mensal (gera a despesa "funcionarios" todo mes)
export interface Profissional {
  id: number;
  nome: string;
  salario: number;
  ativo: boolean | number;
}

export interface ResumoFinanceiro {
  faturamento: number;
  recebido: number;
  a_receber: number;
  total_reservas: number;
  gasto_agua: number;
  gasto_luz: number;
  gasto_profissionais: number;
  gasto_outros: number;
  gasto_manutencao: number;
  gastos: number;
  lucro: number;
}

export interface Painel {
  hoje: string;
  pendentes: Reserva[];
  reservas_hoje: Reserva[];
  mes?: ResumoFinanceiro; // so para o admin
}

export interface Configuracao {
  nome?: string;
  percentual_sinal: number;
  chave_pix: string | null;
  whatsapp: string | null;
  horas_expiracao_pendente: number;
}
