// Despesas e profissionais (admin): contas de agua/luz (com comprovante), outras despesas e a folha
// dos profissionais (cada profissional ativo gera sozinho a despesa do mes). Tudo entra nos relatorios.
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { DespesaService } from '../../core/services/despesa.service';
import { ProfissionalService } from '../../core/services/gestao.service';
import { CategoriaDespesa, Despesa } from '../../core/models/despesa.model';
import { Profissional } from '../../core/models/gestao.model';
import { dataBR, diasDoMes, hojeISO, mensagemErro, mesPorExtenso, moeda, somarMeses } from '../../shared/formatos';


const NOMES_CATEGORIA: Record<CategoriaDespesa, string> = { agua: 'Água', luz: 'Luz', funcionarios: 'Profissionais', outro: 'Outras' };

@Component({
  selector: 'app-financeiro',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './financeiro.page.html',
})
export class FinanceiroPage {
  private despesaService = inject(DespesaService);
  private profissionalService = inject(ProfissionalService);

  aba = signal<'despesas' | 'profissionais'>('despesas');
  mes = signal(hojeISO().slice(0, 7));
  despesas = signal<Despesa[]>([]);
  profissionais = signal<Profissional[]>([]);
  erro = signal<string | null>(null);

  form = { categoria: 'luz' as CategoriaDespesa, descricao: '', valor: null as number | null, data: hojeISO() };
  arquivo: File | null = null;
  formProfissional = { nome: '', salario: null as number | null };

  nomesCategoria = NOMES_CATEGORIA;
  dataBR = dataBR;
  moeda = moeda;
  mesPorExtenso = mesPorExtenso;

  totalPorCategoria = computed(() => {
    const totais: Record<string, number> = { agua: 0, luz: 0, funcionarios: 0, outro: 0 };
    for (const d of this.despesas()) totais[d.categoria] += Number(d.valor);
    return totais;
  });

  totalMes = computed(() => this.despesas().reduce((s, d) => s + Number(d.valor), 0));

  ionViewWillEnter(): void {
    this.carregar();
  }

  mudarMes(quantidade: number): void {
    this.mes.set(somarMeses(this.mes(), quantidade));
    this.carregar();
  }

  carregar(): void {
    const dias = diasDoMes(this.mes());
    this.despesaService.listar({ data_inicio: dias[0], data_fim: dias[dias.length - 1] }).subscribe({
      next: (d) => this.despesas.set(d),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
    this.profissionalService.listar().subscribe((p) => this.profissionais.set(p));
  }

  get exigeComprovante(): boolean {
    return this.form.categoria === 'agua' || this.form.categoria === 'luz';
  }

  aoEscolherArquivo(evento: Event): void {
    this.arquivo = (evento.target as HTMLInputElement).files?.[0] ?? null;
  }

  abrirComprovante(despesa: Despesa): void {
    if (!despesa.comprovante_url) return;
    const aba = window.open('', '_blank'); // abre ja no clique, para o navegador nao bloquear
    this.despesaService.baixarComprovante(despesa.comprovante_url).subscribe({
      next: (arquivo) => {
        const url = URL.createObjectURL(arquivo);
        if (aba) aba.location.href = url;
        else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (erro) => {
        aba?.close();
        this.erro.set(mensagemErro(erro));
      },
    });
  }

  salvarDespesa(): void {
    this.erro.set(null);
    this.despesaService
      .criar({ categoria: this.form.categoria, descricao: this.form.descricao, valor: Number(this.form.valor), data: this.form.data, comprovante: this.arquivo })
      .subscribe({
        next: () => {
          this.form = { ...this.form, descricao: '', valor: null };
          this.arquivo = null;
          this.carregar();
        },
        error: (erro) => this.erro.set(mensagemErro(erro)),
      });
  }

  removerDespesa(despesa: Despesa): void {
    this.despesaService.remover(despesa.id).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  salvarProfissional(): void {
    this.erro.set(null);
    this.profissionalService.criar({ nome: this.formProfissional.nome, salario: Number(this.formProfissional.salario) }).subscribe({
      next: () => {
        this.formProfissional = { nome: '', salario: null };
        this.carregar();
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  atualizarSalario(p: Profissional, valor: string): void {
    this.profissionalService.atualizar(p.id, { salario: Number(valor) }).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  alternarProfissional(p: Profissional): void {
    this.profissionalService.atualizar(p.id, { ativo: !p.ativo }).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }
}
