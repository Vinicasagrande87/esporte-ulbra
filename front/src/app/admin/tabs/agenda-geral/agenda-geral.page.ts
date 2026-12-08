// Aba "Agenda Geral" do admin: fila de reservas aguardando confirmacao + o mesmo calendario do
// cliente em modo admin (ve reservas de qualquer cliente, confirma pendentes, cancela qualquer uma)
import { Component, OnInit, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../../core/services/quadra.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { RecorrenciaService } from '../../../core/services/recorrencia.service';
import { Quadra } from '../../../core/models/quadra.model';
import { Reserva } from '../../../core/models/reserva.model';
import { CalendarioDisponibilidadeComponent } from '../../../shared/calendario-disponibilidade/calendario-disponibilidade.component';

@Component({
  selector: 'app-agenda-geral',
  standalone: true,
  imports: [CommonModule, IonicModule, CalendarioDisponibilidadeComponent],
  templateUrl: './agenda-geral.page.html',
})
export class AgendaGeralPage implements OnInit {
  quadras = signal<Quadra[]>([]); // admin ve todas as quadras, inclusive inativas (agenda historica)
  pendentes = signal<Reserva[]>([]); // reservas de clientes aguardando o admin confirmar
  erro = signal<string | null>(null);

  @ViewChild(CalendarioDisponibilidadeComponent) calendario?: CalendarioDisponibilidadeComponent;

  constructor(
    private quadraService: QuadraService,
    private reservaService: ReservaService,
    private recorrenciaService: RecorrenciaService
  ) {}

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => this.quadras.set(quadras));
    this.carregarPendentes();
  }

  // Busca a fila de pendentes (so as de hoje em diante: as passadas ja nao adianta confirmar)
  carregarPendentes(): void {
    const hoje = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD no fuso local
    this.reservaService.listar({ status: 'pendente' }).subscribe({
      next: (reservas) => this.pendentes.set(reservas.filter((r) => r.data >= hoje)),
      error: () => this.erro.set('Nao foi possivel carregar as reservas pendentes.'),
    });
  }

  // Depois de uma acao na fila, atualiza a fila e o calendario
  private aposAcao(): void {
    this.carregarPendentes();
    this.calendario?.carregarDisponibilidade();
  }

  confirmar(reserva: Reserva): void {
    this.erro.set(null);
    this.reservaService.confirmar(reserva.id).subscribe({
      next: () => this.aposAcao(),
      error: () => this.erro.set('Nao foi possivel confirmar esta reserva.'),
    });
  }

  // Horario fixo: confirma de uma vez todas as ocorrencias futuras pendentes da serie
  confirmarSerie(reserva: Reserva): void {
    if (!reserva.recorrencia_id) {
      return;
    }
    this.erro.set(null);
    this.recorrenciaService.confirmar(reserva.recorrencia_id).subscribe({
      next: () => this.aposAcao(),
      error: () => this.erro.set('Nao foi possivel confirmar este horario fixo.'),
    });
  }

  // Recusar = cancelar a reserva pendente (libera o horario para outra pessoa)
  recusar(reserva: Reserva): void {
    this.erro.set(null);
    this.reservaService.cancelar(reserva.id).subscribe({
      next: () => this.aposAcao(),
      error: () => this.erro.set('Nao foi possivel recusar esta reserva.'),
    });
  }
}
