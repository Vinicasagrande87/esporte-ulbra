// Relatorios que o admin pode escolher para o PDF (mesmos nomes aceitos pela API)
export type TipoRelatorio =
  | 'resumo'
  | 'faturamento'
  | 'ocupacao'
  | 'mensalistas'
  | 'reservas'
  | 'agua'
  | 'luz'
  | 'profissionais'
  | 'outras'
  | 'manutencoes';

// Resposta de GET /relatorios/completo: cada relatorio escolhido vem com os seus dados
export interface RelatoriosCompletos {
  estabelecimento: string;
  data_inicio: string;
  data_fim: string;
  gerado_em: string;
  relatorios: Partial<Record<TipoRelatorio, any>>; // formato de cada um descrito no relatorioController (back)
}
