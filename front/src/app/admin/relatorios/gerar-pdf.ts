// Monta o PDF dos relatorios escolhidos a partir da resposta de GET /relatorios/completo.
// jsPDF e o plugin de tabelas sao carregados so quando o admin pede o PDF (nao pesam no site).
import { RelatoriosCompletos, TipoRelatorio } from '../../core/models/relatorio.model';
import { dataBR, moeda } from '../../shared/formatos';

export const NOMES_RELATORIOS: Record<TipoRelatorio, string> = {
  resumo: 'Resumo financeiro (faturamento x gastos x lucro)',
  faturamento: 'Faturamento por quadra',
  ocupacao: 'Ocupação por quadra (reservas e horas)',
  mensalistas: 'Mensalistas (devido x pago)',
  reservas: 'Lista de reservas confirmadas',
  agua: 'Gastos com água',
  luz: 'Gastos com luz',
  profissionais: 'Gastos com profissionais (folha)',
  outras: 'Outras despesas',
  manutencoes: 'Manutenções',
};

const VERDE: [number, number, number] = [10, 90, 78];

type Tabela = { cabecalho: string[]; linhas: (string | number)[][]; rodape?: (string | number)[] };

const soma = (linhas: any[], campo: string) => linhas.reduce((s, l) => s + Number(l[campo] || 0), 0);

// Converte os dados de cada relatorio em uma tabela (cabecalho, linhas e total)
function montarTabela(tipo: TipoRelatorio, dados: any): Tabela {
  switch (tipo) {
    case 'resumo':
      return {
        cabecalho: ['Item', 'Valor'],
        linhas: [
          ['Faturamento (reservas confirmadas)', moeda(dados.faturamento)],
          ['  Já recebido', moeda(dados.recebido)],
          ['  A receber', moeda(dados.a_receber)],
          ['Gasto com água', moeda(dados.gasto_agua)],
          ['Gasto com luz', moeda(dados.gasto_luz)],
          ['Gasto com profissionais', moeda(dados.gasto_profissionais)],
          ['Outras despesas', moeda(dados.gasto_outros)],
          ['Manutenções', moeda(dados.gasto_manutencao)],
          ['Total de gastos', moeda(dados.gastos)],
        ],
        rodape: ['LUCRO DO PERÍODO', moeda(dados.lucro)],
      };
    case 'faturamento':
      return {
        cabecalho: ['Quadra', 'Reservas', 'Faturado', 'Recebido', 'A receber'],
        linhas: dados.map((l: any) => [l.quadra, l.reservas, moeda(l.total), moeda(l.pago), moeda(l.a_receber)]),
        rodape: ['Total', soma(dados, 'reservas'), moeda(soma(dados, 'total')), moeda(soma(dados, 'pago')), moeda(soma(dados, 'a_receber'))],
      };
    case 'ocupacao':
      return {
        cabecalho: ['Quadra', 'Reservas', 'Avulsas', 'Mensalistas', 'Horas'],
        linhas: dados.map((l: any) => [l.quadra, l.reservas, l.avulsas, l.mensalistas, l.horas]),
        rodape: ['Total', soma(dados, 'reservas'), soma(dados, 'avulsas'), soma(dados, 'mensalistas'), soma(dados, 'horas')],
      };
    case 'mensalistas':
      return {
        cabecalho: ['Mensalista', 'Reservas', 'Total', 'Pago', 'A receber'],
        linhas: dados.map((l: any) => [l.mensalista, l.reservas, moeda(l.total), moeda(l.pago), moeda(l.a_receber)]),
        rodape: ['Total', soma(dados, 'reservas'), moeda(soma(dados, 'total')), moeda(soma(dados, 'pago')), moeda(soma(dados, 'a_receber'))],
      };
    case 'reservas':
      return {
        cabecalho: ['Data', 'Horário', 'Quadra', 'Cliente', 'Tipo', 'Valor', 'Pagamento'],
        linhas: dados.map((l: any) => [dataBR(l.data), l.horario, l.quadra, l.cliente, l.tipo, moeda(l.valor), l.pagamento]),
        rodape: ['Total', '', '', '', `${dados.length} reservas`, moeda(soma(dados, 'valor')), ''],
      };
    case 'agua':
    case 'luz':
    case 'profissionais':
    case 'outras':
      return {
        cabecalho: ['Data', 'Descrição', 'Comprovante', 'Valor'],
        linhas: dados.map((l: any) => [dataBR(l.data), l.descricao, l.comprovante ? 'Sim' : '-', moeda(l.valor)]),
        rodape: ['Total', '', '', moeda(soma(dados, 'valor'))],
      };
    case 'manutencoes':
      return {
        cabecalho: ['Quadra', 'Período', 'Tipo', 'Descrição', 'Valor'],
        linhas: dados.map((l: any) => [l.quadra, l.periodo.split(' a ').map(dataBR).join(' a '), l.tipo, l.descricao, moeda(l.valor)]),
        rodape: ['Total', '', '', '', moeda(soma(dados, 'valor'))],
      };
  }
}

export async function gerarPdf(dados: RelatoriosCompletos, tipos: TipoRelatorio[]): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margem = 40;
  const largura = doc.internal.pageSize.getWidth();

  // Cabecalho do documento
  doc.setFillColor(...VERDE);
  doc.rect(0, 0, largura, 70, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(dados.estabelecimento || 'Complexo Esportivo', margem, 32);
  doc.setFontSize(10);
  doc.text(`Relatórios de ${dataBR(dados.data_inicio)} a ${dataBR(dados.data_fim)}  ·  gerado em ${dataBR(dados.gerado_em.slice(0, 10))} ${dados.gerado_em.slice(11)}`, margem, 52);
  doc.setTextColor(30, 30, 30);

  let y = 95;
  for (const tipo of tipos) {
    const conteudo = dados.relatorios[tipo];
    if (conteudo === undefined) continue;

    if (y > doc.internal.pageSize.getHeight() - 120) {
      doc.addPage();
      y = 50;
    }
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(NOMES_RELATORIOS[tipo], margem, y);
    doc.setFont('helvetica', 'normal');

    const tabela = montarTabela(tipo, conteudo);
    if (!tabela.linhas.length) {
      doc.setFontSize(10);
      doc.setTextColor(120, 120, 120);
      doc.text('Nada registrado no período.', margem, y + 18);
      doc.setTextColor(30, 30, 30);
      y += 44;
      continue;
    }

    autoTable(doc, {
      startY: y + 8,
      margin: { left: margem, right: margem },
      head: [tabela.cabecalho],
      body: tabela.linhas,
      foot: tabela.rodape ? [tabela.rodape] : undefined,
      showFoot: 'lastPage',
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: VERDE, textColor: 255 },
      footStyles: { fillColor: [226, 182, 122], textColor: [5, 56, 48], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [244, 248, 247] },
    });
    y = (doc as any).lastAutoTable.finalY + 30;
  }

  // Numero das paginas
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(140, 140, 140);
    doc.text(`Página ${i} de ${paginas}`, largura - margem, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }

  doc.save(`relatorios_${dados.data_inicio}_a_${dados.data_fim}.pdf`);
}
