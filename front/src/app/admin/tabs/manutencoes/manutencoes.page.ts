// Aba "Manutencoes" do admin: agenda periodos de manutencao (que bloqueiam a quadra) e registra o custo
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { ManutencaoService } from '../../../core/services/manutencao.service';
import { QuadraService } from '../../../core/services/quadra.service';
import { Manutencao } from '../../../core/models/manutencao.model';
import { Quadra } from '../../../core/models/quadra.model';
import { Reserva } from '../../../core/models/reserva.model';

@Component({
  selector: 'app-manutencoes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, IonicModule],
  templateUrl: './manutencoes.page.html',
})
export class ManutencoesPage implements OnInit {
  quadras = signal<Quadra[]>([]); // usadas para popular o select do formulario
  manutencoes = signal<Manutencao[]>([]); // historico de manutencoes cadastradas
  reservasAfetadas = signal<Reserva[]>([]); // aviso: reservas que ja existiam no periodo cadastrado agora

  private fb = inject(NonNullableFormBuilder);
  private manutencaoService = inject(ManutencaoService);
  private quadraService = inject(QuadraService);

  formulario = this.fb.group({
    quadra_id: [null as number | null, [Validators.required]],
    data_inicio: ['', [Validators.required]],
    data_fim: ['', [Validators.required]],
    tipo: ['preventiva' as 'preventiva' | 'corretiva', [Validators.required]],
    descricao: [''],
    valor_gasto: [0],
  });

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => this.quadras.set(quadras));
    this.carregar();
  }

  carregar(): void {
    this.manutencaoService.listar().subscribe((manutencoes) => this.manutencoes.set(manutencoes));
  }

  // Acha o nome da quadra a partir do id, para exibir na lista sem precisar de outro join
  nomeQuadra(quadraId: number): string {
    return this.quadras().find((q) => q.id === quadraId)?.nome ?? `Quadra #${quadraId}`;
  }

  // Cadastra uma nova manutencao; o backend avisa quais reservas existentes caem no periodo bloqueado
  salvar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const dados = this.formulario.getRawValue();
    this.reservasAfetadas.set([]); // limpa o aviso da tentativa anterior

    this.manutencaoService
      .criar({
        quadra_id: dados.quadra_id!,
        data_inicio: dados.data_inicio!,
        data_fim: dados.data_fim!,
        tipo: dados.tipo!,
        descricao: dados.descricao || undefined,
        valor_gasto: dados.valor_gasto || 0,
      })
      .subscribe((resposta) => {
        this.reservasAfetadas.set(resposta.reservas_afetadas); // mostra o aviso, se houver
        this.formulario.reset({ quadra_id: null, data_inicio: '', data_fim: '', tipo: 'preventiva', descricao: '', valor_gasto: 0 });
        this.carregar();
      });
  }

  // Remove uma manutencao cadastrada por engano
  remover(manutencao: Manutencao): void {
    this.manutencaoService.remover(manutencao.id).subscribe(() => this.carregar());
  }
}
