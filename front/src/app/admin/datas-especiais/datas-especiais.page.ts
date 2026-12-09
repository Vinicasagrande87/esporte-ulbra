// Feriados e datas especiais (admin): fecha um dia inteiro ou muda o horario so naquele dia,
// para todas as quadras ou uma especifica. Vale mais que o horario semanal.
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { HorarioService } from '../../core/services/gestao.service';
import { QuadraService } from '../../core/services/quadra.service';
import { ExcecaoHorario } from '../../core/models/gestao.model';
import { Quadra } from '../../core/models/quadra.model';
import { dataCurta, hojeISO, mensagemErro } from '../../shared/formatos';

const HORARIOS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

@Component({
  selector: 'app-datas-especiais',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './datas-especiais.page.html',
})
export class DatasEspeciaisPage {
  private horarioService = inject(HorarioService);
  private quadraService = inject(QuadraService);

  excecoes = signal<ExcecaoHorario[]>([]);
  quadras = signal<Quadra[]>([]);
  erro = signal<string | null>(null);

  hoje = hojeISO();
  horarios = HORARIOS;
  dataCurta = dataCurta;
  form = { data: '', quadraId: null as number | null, fechado: true, abertura: '08:00', fechamento: '18:00', motivo: '' };

  ionViewWillEnter(): void {
    this.carregar();
    this.quadraService.listar().subscribe((q) => this.quadras.set(q));
  }

  carregar(): void {
    this.horarioService.listarExcecoes().subscribe((lista) => this.excecoes.set(lista));
  }

  salvar(): void {
    this.erro.set(null);
    const f = this.form;
    this.horarioService
      .criarExcecao({
        data: f.data,
        quadra_id: f.quadraId,
        fechado: f.fechado,
        ...(f.fechado ? {} : { hora_abertura: f.abertura, hora_fechamento: f.fechamento }),
        motivo: f.motivo || undefined,
      })
      .subscribe({
        next: () => {
          this.form = { ...this.form, data: '', motivo: '' };
          this.carregar();
        },
        error: (erro) => this.erro.set(mensagemErro(erro)),
      });
  }

  remover(excecao: ExcecaoHorario): void {
    this.horarioService.removerExcecao(excecao.id).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }
}
