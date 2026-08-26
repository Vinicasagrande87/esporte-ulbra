// Aba "Relatorios" do admin: resumo financeiro, faturamento/ocupacao/manutencao por quadra,
// e lancamento de despesas operacionais (agua, luz, funcionarios) com comprovante anexado
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RelatorioService } from '../../../core/services/relatorio.service';
import { DespesaService } from '../../../core/services/despesa.service';
import { RelatorioPorCategoria, RelatorioPorQuadra, ResumoFinanceiro } from '../../../core/models/relatorio.model';
import { Despesa } from '../../../core/models/despesa.model';
import { environment } from '../../../../environments/environment';

// Endereco base da API (sem o "/api" final), usado para montar o link completo do comprovante
const ORIGEM_API = environment.apiUrl.replace(/\/api$/, '');

@Component({
  selector: 'app-relatorios',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, IonicModule],
  templateUrl: './relatorios.page.html',
})
export class RelatoriosPage implements OnInit {
  private relatorioService = inject(RelatorioService);
  private despesaService = inject(DespesaService);
  private fb = inject(NonNullableFormBuilder);

  dataInicio = signal<string>(''); // filtro de periodo, vazio = sem limite inferior
  dataFim = signal<string>(''); // filtro de periodo, vazio = sem limite superior

  resumo = signal<ResumoFinanceiro | null>(null);
  faturamento = signal<RelatorioPorQuadra[]>([]);
  ocupacao = signal<RelatorioPorQuadra[]>([]);
  gastoManutencao = signal<RelatorioPorQuadra[]>([]);
  gastoOperacional = signal<RelatorioPorCategoria[]>([]);
  despesas = signal<Despesa[]>([]);

  arquivoComprovante = signal<File | null>(null); // arquivo escolhido no input, fora do formulario reativo

  formularioDespesa = this.fb.group({
    categoria: this.fb.control<'agua' | 'luz' | 'funcionarios' | 'outro'>('agua', [Validators.required]),
    descricao: [''],
    valor: [0, [Validators.required, Validators.min(0.01)]],
    data: ['', [Validators.required]],
  });

  ngOnInit(): void {
    this.carregar();
  }

  // Recarrega todos os relatorios e a lista de despesas, aplicando o filtro de periodo atual
  carregar(): void {
    const filtro = { data_inicio: this.dataInicio() || undefined, data_fim: this.dataFim() || undefined };

    this.relatorioService.resumoFinanceiro(filtro).subscribe((dados) => this.resumo.set(dados));
    this.relatorioService.faturamento(filtro).subscribe((dados) => this.faturamento.set(dados));
    this.relatorioService.ocupacao(filtro).subscribe((dados) => this.ocupacao.set(dados));
    this.relatorioService.gastoManutencao(filtro).subscribe((dados) => this.gastoManutencao.set(dados));
    this.relatorioService.gastoOperacional(filtro).subscribe((dados) => this.gastoOperacional.set(dados));
    this.despesaService.listar(filtro).subscribe((dados) => this.despesas.set(dados));
  }

  // Guarda o arquivo escolhido no input de comprovante (PDF/foto da conta)
  aoSelecionarArquivo(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.arquivoComprovante.set(input.files?.[0] ?? null);
  }

  // Monta o link completo para abrir o comprovante de uma despesa em outra aba
  linkComprovante(despesa: Despesa): string | null {
    return despesa.comprovante_url ? `${ORIGEM_API}${despesa.comprovante_url}` : null;
  }

  // Lanca a despesa preenchida no formulario, com o comprovante anexado (se houver)
  salvarDespesa(): void {
    if (this.formularioDespesa.invalid) {
      this.formularioDespesa.markAllAsTouched();
      return;
    }

    const dados = this.formularioDespesa.getRawValue();
    this.despesaService
      .criar({ ...dados, comprovante: this.arquivoComprovante() })
      .subscribe(() => {
        this.formularioDespesa.reset({ categoria: 'agua', descricao: '', valor: 0, data: '' });
        this.arquivoComprovante.set(null);
        this.carregar(); // atualiza a lista e os relatorios com a nova despesa
      });
  }

  // Remove uma despesa lancada por engano
  removerDespesa(despesa: Despesa): void {
    this.despesaService.remover(despesa.id).subscribe(() => this.carregar());
  }
}
