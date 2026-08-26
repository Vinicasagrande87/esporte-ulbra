// Categorias de despesa operacional aceitas pelo backend
export type CategoriaDespesa = 'agua' | 'luz' | 'funcionarios' | 'outro';

// Representa uma despesa operacional (nao ligada a uma quadra especifica, ao contrario de manutencao)
export interface Despesa {
  id: number;
  categoria: CategoriaDespesa;
  descricao?: string;
  valor: number;
  data: string; // formato YYYY-MM-DD, mes/dia de referencia do gasto
  comprovante_url?: string | null; // caminho do PDF/foto da conta anexado, se houver
}

// Dados enviados ao lancar uma nova despesa (o comprovante e opcional)
export interface NovaDespesa {
  categoria: CategoriaDespesa;
  descricao?: string;
  valor: number;
  data: string;
  comprovante?: File | null;
}
