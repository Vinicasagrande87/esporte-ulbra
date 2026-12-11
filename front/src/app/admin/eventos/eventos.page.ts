// Eventos (admin): reserva quadras e o estadio de futebol para eventos da Ulbra. As quadras escolhidas
// ficam indisponiveis para locacao no periodo (no site e na agenda da equipe).
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { EventoService } from '../../core/services/evento.service';
import { QuadraService } from '../../core/services/quadra.service';
import { Evento } from '../../core/models/evento.model';
import { Quadra } from '../../core/models/quadra.model';
import { dataBR, hojeISO, mensagemErro } from '../../shared/formatos';

// 06:00 a 24:00, de meia em meia hora
const HORARIOS = Array.from({ length: 37 }, (_, i) => {
  const minutos = 6 * 60 + i * 30;
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${minutos % 60 ? '30' : '00'}`;
});

function formularioVazio() {
  return { nome: '', descricao: '', dataInicio: '', dataFim: '', diaTodo: true, horaInicio: '08:00', horaFim: '12:00', estadio: false };
}

@Component({
  selector: 'app-eventos',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './eventos.page.html',
  styleUrls: ['./eventos.page.scss'],
})
export class EventosPage {
  private eventoService = inject(EventoService);
  private quadraService = inject(QuadraService);

  quadras = signal<Quadra[]>([]);
  eventos = signal<Evento[]>([]);
  escolhidas = signal<Set<number>>(new Set());
  erro = signal<string | null>(null);
  sucesso = signal<string | null>(null);
  salvando = signal(false);
  removendo = signal<number | null>(null); // evento aguardando confirmacao de remocao
  verPassados = false;

  form = formularioVazio();
  horarios = HORARIOS;
  hoje = hojeISO();
  dataBR = dataBR;

  ionViewWillEnter(): void {
    this.quadraService.listar().subscribe((q) => this.quadras.set(q.filter((x) => x.ativa !== false)));
    this.carregar();
  }

  carregar(): void {
    this.eventoService.listar(this.verPassados).subscribe({
      next: (e) => this.eventos.set(e),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  alternarQuadra(id: number): void {
    const novo = new Set(this.escolhidas());
    novo.has(id) ? novo.delete(id) : novo.add(id);
    this.escolhidas.set(novo);
  }

  todasQuadras(marcar: boolean): void {
    this.escolhidas.set(marcar ? new Set(this.quadras().map((q) => q.id)) : new Set());
  }

  podeSalvar(): boolean {
    const f = this.form;
    return f.nome.trim().length >= 3 && !!f.dataInicio && (this.escolhidas().size > 0 || f.estadio) && (f.diaTodo || f.horaInicio < f.horaFim);
  }

  salvar(): void {
    const f = this.form;
    this.erro.set(null);
    this.sucesso.set(null);
    this.salvando.set(true);
    this.eventoService
      .criar({
        nome: f.nome.trim(),
        descricao: f.descricao.trim() || undefined,
        data_inicio: f.dataInicio,
        data_fim: f.dataFim || f.dataInicio,
        dia_todo: f.diaTodo,
        hora_inicio: f.diaTodo ? undefined : f.horaInicio,
        hora_fim: f.diaTodo ? undefined : f.horaFim,
        quadra_ids: [...this.escolhidas()],
        estadio: f.estadio,
      })
      .subscribe({
        next: (evento) => {
          this.salvando.set(false);
          this.sucesso.set(`Evento "${evento.nome}" salvo. ${this.locais(evento)} fora da locação em ${this.periodo(evento)}.`);
          this.form = formularioVazio();
          this.escolhidas.set(new Set());
          this.carregar();
        },
        error: (erro) => {
          this.salvando.set(false);
          this.erro.set(mensagemErro(erro));
        },
      });
  }

  remover(evento: Evento): void {
    this.eventoService.remover(evento.id).subscribe({
      next: () => {
        this.removendo.set(null);
        this.sucesso.set(`Evento "${evento.nome}" removido: os horários voltaram a ficar livres.`);
        this.carregar();
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  periodo(e: Evento): string {
    const dias = e.data_inicio === e.data_fim ? dataBR(e.data_inicio) : `${dataBR(e.data_inicio)} a ${dataBR(e.data_fim)}`;
    return `${dias} · ${e.hora_inicio ? `${e.hora_inicio} às ${e.hora_fim}` : 'dia todo'}`;
  }

  locais(e: Evento): string {
    return [...e.quadras.map((q) => q.nome), ...(e.estadio ? ['Estádio de futebol'] : [])].join(', ');
  }
}
