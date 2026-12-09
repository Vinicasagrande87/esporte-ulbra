// Detalhe de uma reserva para a equipe, com todas as acoes: confirmar, recusar/cancelar (com motivo),
// marcar pagamento, editar horario/valor/observacao e chamar o cliente no WhatsApp.
// Usado na agenda, no painel e na tela de mensalistas. Emite "alterou" depois de qualquer acao.
import { Component, EventEmitter, Input, OnChanges, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Observable } from 'rxjs';
import { Reserva } from '../../core/models/reserva.model';
import { ReservaService } from '../../core/services/reserva.service';
import { dataBR, dataCurta, linkWhatsApp, mensagemErro, moeda, telefoneBR } from '../../shared/formatos';

type Modo = 'ver' | 'editar' | 'cancelar' | 'pagar';

@Component({
  selector: 'app-reserva-acoes',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './reserva-acoes.component.html',
  styleUrl: './reserva-acoes.component.scss',
})
export class ReservaAcoesComponent implements OnChanges {
  @Input({ required: true }) reserva!: Reserva;
  @Input() compacto = false; // lista: so o essencial + botoes principais
  @Output() alterou = new EventEmitter<Reserva>();

  private reservaService = inject(ReservaService);

  modo = signal<Modo>('ver');
  trabalhando = signal(false);
  erro = signal<string | null>(null);

  // campos dos formularios
  motivo = '';
  formaPagamento = 'pix';
  edicao = { data: '', hora_inicio: '', hora_fim: '', valor_cobrado: 0, observacao: '' };

  moeda = moeda;
  dataBR = dataBR;
  dataCurta = dataCurta;
  telefoneBR = telefoneBR;

  ngOnChanges(): void {
    this.modo.set('ver');
    this.erro.set(null);
  }

  get linkWhats(): string | null {
    const r = this.reserva;
    const situacao = r.status === 'confirmada' ? 'está confirmada ✅' : r.status === 'pendente' ? 'está aguardando o sinal' : 'foi cancelada';
    return linkWhatsApp(
      r.telefone_cliente,
      `Olá, ${r.nome_cliente?.split(' ')[0] ?? ''}! Sua reserva na ${r.nome_quadra} em ${dataCurta(r.data)}, ${r.hora_inicio} às ${r.hora_fim}, ${situacao}.`
    );
  }

  abrirEdicao(): void {
    const r = this.reserva;
    this.edicao = { data: r.data, hora_inicio: r.hora_inicio, hora_fim: r.hora_fim, valor_cobrado: Number(r.valor_cobrado), observacao: r.observacao ?? '' };
    this.modo.set('editar');
  }

  private executar(acao: Observable<Reserva>): void {
    this.trabalhando.set(true);
    this.erro.set(null);
    acao.subscribe({
      next: (reserva) => {
        this.trabalhando.set(false);
        this.modo.set('ver');
        this.motivo = '';
        this.alterou.emit(reserva);
      },
      error: (erro) => {
        this.trabalhando.set(false);
        this.erro.set(mensagemErro(erro));
      },
    });
  }

  confirmar(): void {
    this.executar(this.reservaService.confirmar(this.reserva.id));
  }

  cancelar(): void {
    this.executar(this.reservaService.cancelar(this.reserva.id, this.motivo.trim() || undefined));
  }

  pagar(pago: boolean): void {
    this.executar(this.reservaService.atualizarPagamento(this.reserva.id, pago ? 'pago' : 'pendente', pago ? this.formaPagamento : undefined));
  }

  salvarEdicao(): void {
    const r = this.reserva;
    const e = this.edicao;
    const mudouHorario = e.data !== r.data || e.hora_inicio !== r.hora_inicio || e.hora_fim !== r.hora_fim;
    this.executar(
      this.reservaService.atualizar(r.id, {
        ...(mudouHorario ? { data: e.data, hora_inicio: e.hora_inicio, hora_fim: e.hora_fim } : {}),
        valor_cobrado: Number(e.valor_cobrado),
        observacao: e.observacao,
      })
    );
  }
}
