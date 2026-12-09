// Manutencoes (admin): periodos que bloqueiam a quadra na agenda, com o custo (entra nos relatorios)
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { ManutencaoService } from '../../core/services/manutencao.service';
import { QuadraService } from '../../core/services/quadra.service';
import { Manutencao, TipoManutencao } from '../../core/models/manutencao.model';
import { Quadra } from '../../core/models/quadra.model';
import { dataBR, mensagemErro, moeda } from '../../shared/formatos';

@Component({
  selector: 'app-manutencoes',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './manutencoes.page.html',
})
export class ManutencoesPage {
  private manutencaoService = inject(ManutencaoService);
  private quadraService = inject(QuadraService);

  quadras = signal<Quadra[]>([]);
  manutencoes = signal<Manutencao[]>([]);
  avisoReservas = signal<number>(0); // reservas ja existentes que caem no periodo cadastrado
  erro = signal<string | null>(null);

  form = { quadraId: null as number | null, dataInicio: '', dataFim: '', tipo: 'preventiva' as TipoManutencao, descricao: '', valor: 0 };

  dataBR = dataBR;
  moeda = moeda;

  ionViewWillEnter(): void {
    this.quadraService.listar().subscribe((q) => this.quadras.set(q));
    this.carregar();
  }

  carregar(): void {
    this.manutencaoService.listar().subscribe((m) => this.manutencoes.set(m));
  }

  nomeQuadra(id: number): string {
    return this.quadras().find((q) => q.id === id)?.nome ?? `Quadra #${id}`;
  }

  salvar(): void {
    const f = this.form;
    if (!f.quadraId || !f.dataInicio) return;
    this.erro.set(null);
    this.avisoReservas.set(0);
    this.manutencaoService
      .criar({
        quadra_id: f.quadraId,
        data_inicio: f.dataInicio,
        data_fim: f.dataFim || f.dataInicio,
        tipo: f.tipo,
        descricao: f.descricao || undefined,
        valor_gasto: Number(f.valor) || 0,
      })
      .subscribe({
        next: (resposta) => {
          this.avisoReservas.set(resposta.reservas_afetadas?.length ?? 0);
          this.form = { ...this.form, dataInicio: '', dataFim: '', descricao: '', valor: 0 };
          this.carregar();
        },
        error: (erro) => this.erro.set(mensagemErro(erro)),
      });
  }

  atualizarValor(m: Manutencao, valor: string): void {
    this.manutencaoService.atualizar(m.id, { valor_gasto: Number(valor) || 0 }).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  remover(m: Manutencao): void {
    this.manutencaoService.remover(m.id).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }
}
