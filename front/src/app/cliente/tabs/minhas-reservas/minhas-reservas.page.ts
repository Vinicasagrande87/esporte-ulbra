// Aba "Minhas Reservas" do cliente: lista reservas avulsas e horarios fixos (recorrencias)
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { ReservaService } from '../../../core/services/reserva.service';
import { RecorrenciaService } from '../../../core/services/recorrencia.service';
import { Reserva, StatusReserva } from '../../../core/models/reserva.model';
import { Configuracao, ConfiguracaoService } from '../../../core/services/configuracao.service';
import { Recorrencia } from '../../../core/models/recorrencia.model';

// Nomes dos dias da semana para exibir a recorrencia de forma legivel (indice = dia_semana)
const NOMES_DIA_SEMANA = ['Domingo', 'Segunda', 'Terca', 'Quarta', 'Quinta', 'Sexta', 'Sabado'];

@Component({
  selector: 'app-minhas-reservas',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './minhas-reservas.page.html',
})
export class MinhasReservasPage implements OnInit {
  reservas = signal<Reserva[]>([]); // reservas avulsas do cliente logado (passadas e futuras)
  recorrencias = signal<Recorrencia[]>([]); // horarios fixos do cliente logado
  configuracao = signal<Configuracao | null>(null); // % do sinal e chave Pix, para orientar o pagamento

  constructor(
    private reservaService: ReservaService,
    private recorrenciaService: RecorrenciaService,
    private configuracaoService: ConfiguracaoService
  ) {}

  ngOnInit(): void {
    this.carregar();
  }

  // Recarrega as duas listas (chamado tambem apos cancelar algo, para refletir a mudanca)
  carregar(): void {
    // O backend ja filtra automaticamente pelo usuario logado quando ele nao e admin
    this.reservaService.listar().subscribe((reservas) => this.reservas.set(reservas));
    this.recorrenciaService.listar().subscribe((recorrencias) => this.recorrencias.set(recorrencias));
    this.configuracaoService.obter().subscribe((config) => this.configuracao.set(config));
  }

  // Cor e texto do badge de cada status da reserva
  corStatus(status: StatusReserva): string {
    return { pendente: 'warning', confirmada: 'success', cancelada: 'medium' }[status];
  }

  textoStatus(status: StatusReserva): string {
    return { pendente: 'Aguardando confirmacao', confirmada: 'Confirmada', cancelada: 'Cancelada' }[status];
  }

  // Traduz o numero do dia da semana (0-6) para o nome em portugues
  nomeDiaSemana(dia: number): string {
    return NOMES_DIA_SEMANA[dia] ?? '';
  }

  // Cancela uma reserva avulsa especifica
  cancelarReserva(reserva: Reserva): void {
    this.reservaService.cancelar(reserva.id).subscribe(() => this.carregar());
  }

  // Cancela a serie inteira de um horario fixo (nao afeta ocorrencias ja passadas, regra do backend)
  cancelarRecorrencia(recorrencia: Recorrencia): void {
    this.recorrenciaService.cancelar(recorrencia.id).subscribe(() => this.carregar());
  }
}
