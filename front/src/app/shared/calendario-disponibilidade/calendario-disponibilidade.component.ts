// Componente compartilhado entre cliente e admin: mostra um calendario mensal para escolher o dia
// e, abaixo, a grade de horarios daquele dia (livre / ocupado / em manutencao) para uma quadra.
// O cliente ve e reserva horarios livres (a reserva fica pendente ate o admin confirmar); o admin ve
// todas as reservas, confirma as pendentes e pode cancelar/recusar qualquer uma. Sem login, so ve.
import { Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; // usado pelo ngModel do ion-select
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { Quadra } from '../../core/models/quadra.model';
import { Disponibilidade, Reserva } from '../../core/models/reserva.model';
import { ReservaService } from '../../core/services/reserva.service';
import { AuthService } from '../../core/services/auth.service';
import { ConfiguracaoService } from '../../core/services/configuracao.service';

// Horario de funcionamento do complexo: usado para gerar a grade de slots de 1h
const HORA_ABERTURA = 7; // 07:00
const HORA_FECHAMENTO = 23; // ultimo slot comeca as 22:00 e termina as 23:00

// Situacao visual de cada slot de horario na grade
type SituacaoSlot = 'livre' | 'ocupada' | 'minha' | 'manutencao';

// Um slot de horario pronto para o template desenhar
interface Slot {
  horaInicio: string; // ex: "10:00"
  horaFim: string; // ex: "11:00"
  situacao: SituacaoSlot; // define a cor/acao disponivel no template
  reserva?: Disponibilidade['ocupados'][number]; // presente quando o slot esta ocupado
  pendente?: boolean; // reserva aguardando confirmacao do admin
}

@Component({
  selector: 'app-calendario-disponibilidade',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './calendario-disponibilidade.component.html',
  styleUrl: './calendario-disponibilidade.component.scss',
})
export class CalendarioDisponibilidadeComponent implements OnChanges {
  @Input() quadras: Quadra[] = []; // lista de quadras disponiveis para escolher no select
  @Input() modoAdmin = false; // true = tela do admin (ve/cancela reserva de qualquer cliente)

  // Emitido sempre que uma reserva e criada ou cancelada, para a pagina-pai poder atualizar outras listas
  @Output() alterou = new EventEmitter<void>();

  quadraSelecionadaId = signal<number | null>(null); // quadra escolhida no select
  dataSelecionada = signal<string>(new Date().toISOString()); // data escolhida no ion-datetime (ISO completo)
  slots = signal<Slot[]>([]); // grade de horarios calculada para a quadra/data escolhidas
  carregando = signal(false); // controla o spinner enquanto busca a disponibilidade
  erro = signal<string | null>(null); // mensagem de erro (ex: conflito ao tentar reservar)
  aviso = signal<string | null>(null); // mensagem de sucesso (ex: reserva enviada, pague o sinal)

  constructor(
    private reservaService: ReservaService,
    private authService: AuthService,
    private configuracaoService: ConfiguracaoService,
    private router: Router
  ) {}

  // Quando a lista de quadras chega (via @Input), seleciona a primeira automaticamente
  ngOnChanges(): void {
    if (this.quadraSelecionadaId() === null && this.quadras.length > 0) {
      this.quadraSelecionadaId.set(this.quadras[0].id);
      this.carregarDisponibilidade();
    }
  }

  // Formata a data escolhida no ion-datetime (ISO completo) para o formato YYYY-MM-DD usado pela API
  private dataFormatada(): string {
    return this.dataSelecionada().slice(0, 10);
  }

  // Chamado quando o usuario troca a quadra no select
  aoTrocarQuadra(): void {
    this.carregarDisponibilidade();
  }

  // Chamado quando o usuario escolhe outro dia no calendario
  aoTrocarData(valor: string | string[] | null | undefined): void {
    if (typeof valor === 'string') {
      this.dataSelecionada.set(valor); // guarda a nova data escolhida
      this.carregarDisponibilidade(); // recarrega a grade de horarios para o novo dia
    }
  }

  // Busca a disponibilidade da quadra/data escolhidas e monta a grade de slots
  carregarDisponibilidade(): void {
    const quadraId = this.quadraSelecionadaId();
    if (!quadraId) {
      return; // ainda nao ha quadra escolhida, nada a fazer
    }

    this.carregando.set(true);
    this.erro.set(null);

    this.reservaService.disponibilidade(quadraId, this.dataFormatada()).subscribe({
      next: (disponibilidade) => {
        this.slots.set(this.montarSlots(disponibilidade.ocupados, disponibilidade.emManutencao));
        this.carregando.set(false);
      },
      error: () => {
        this.erro.set('Nao foi possivel carregar a agenda. Tente novamente.');
        this.carregando.set(false);
      },
    });
  }

  // Gera a grade de horarios de 1h dentro do horario de funcionamento, cruzando com as reservas ocupadas
  private montarSlots(ocupados: Disponibilidade['ocupados'], emManutencao: boolean): Slot[] {
    const usuarioLogado = this.authService.usuario();
    const slots: Slot[] = [];

    for (let hora = HORA_ABERTURA; hora < HORA_FECHAMENTO; hora++) {
      const horaInicio = `${String(hora).padStart(2, '0')}:00`; // ex: "07:00"
      const horaFim = `${String(hora + 1).padStart(2, '0')}:00`; // ex: "08:00"

      if (emManutencao) {
        slots.push({ horaInicio, horaFim, situacao: 'manutencao' });
        continue; // dia inteiro bloqueado, nao ha o que cruzar com reservas
      }

      // Procura uma reserva que ocupe este slot especifico (mesmo horario de inicio).
      // slice(0, 5): o Postgres devolve "10:00:00", o SQLite "10:00"
      const reservaDoSlot = ocupados.find((r) => r.hora_inicio.slice(0, 5) === horaInicio);

      if (!reservaDoSlot) {
        slots.push({ horaInicio, horaFim, situacao: 'livre' });
      } else {
        const ehMinha = usuarioLogado != null && reservaDoSlot.usuario_id === usuarioLogado.id;
        slots.push({
          horaInicio,
          horaFim,
          situacao: ehMinha ? 'minha' : 'ocupada',
          reserva: reservaDoSlot,
          pendente: reservaDoSlot.status === 'pendente',
        });
      }
    }

    return slots;
  }

  // Clica em um slot livre para reservar. Reservar exige conta: sem login, manda para o login
  // (com volta para esta mesma pagina depois de entrar ou se cadastrar).
  reservar(slot: Slot): void {
    if (slot.situacao !== 'livre' || !this.quadraSelecionadaId()) {
      return; // so reserva slot livre, com quadra escolhida
    }

    if (!this.authService.usuario()) {
      this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
      return;
    }

    this.criarReserva(slot);
  }

  // Cria a reserva como o usuario logado. Do cliente, ela nasce pendente: avisa que precisa
  // aguardar a confirmacao e, se houver sinal, quanto e para qual chave Pix pagar.
  private criarReserva(slot: Slot): void {
    const quadraId = this.quadraSelecionadaId();
    if (!quadraId) {
      return;
    }

    this.erro.set(null);
    this.aviso.set(null);
    this.reservaService
      .criar({
        quadra_id: quadraId,
        data: this.dataFormatada(),
        hora_inicio: slot.horaInicio,
        hora_fim: slot.horaFim,
      })
      .subscribe({
        next: (reserva) => {
          this.carregarDisponibilidade(); // atualiza a grade com o novo horario ocupado
          this.alterou.emit(); // avisa a pagina-pai (ex: atualizar "minhas reservas")
          this.mostrarAvisoReserva(reserva);
        },
        error: (erro) => {
          // 409 = conflito de horario (outra pessoa reservou entre a busca e o clique)
          this.erro.set(erro.status === 409 ? 'Este horario acabou de ser reservado por outra pessoa.' : 'Nao foi possivel reservar. Tente novamente.');
        },
      });
  }

  // Monta a mensagem pos-reserva: confirmada direto (admin) ou pendente, com as instrucoes do sinal
  private mostrarAvisoReserva(reserva: Reserva): void {
    if (reserva.status === 'confirmada') {
      this.aviso.set('Reserva criada e confirmada.');
      return;
    }

    const sinal = Number(reserva.valor_sinal);
    if (!sinal) {
      this.aviso.set('Reserva enviada! Ela fica pendente ate o complexo confirmar.');
      return;
    }

    this.configuracaoService.obter().subscribe({
      next: (config) => {
        const pix = config.chave_pix ? ` via Pix (chave: ${config.chave_pix})` : '';
        this.aviso.set(
          `Reserva enviada! Para confirmar, pague o sinal de R$ ${sinal.toFixed(2)}${pix}. Ela fica pendente ate o complexo confirmar o pagamento.`
        );
      },
      error: () => this.aviso.set(`Reserva enviada! Pague o sinal de R$ ${sinal.toFixed(2)} para o complexo confirmar.`),
    });
  }

  // Admin confirma uma reserva pendente (ex: depois de receber o sinal)
  confirmar(slot: Slot): void {
    if (!slot.reserva?.id) {
      return;
    }

    this.erro.set(null);
    this.reservaService.confirmar(slot.reserva.id).subscribe({
      next: () => {
        this.carregarDisponibilidade();
        this.alterou.emit();
      },
      error: () => this.erro.set('Nao foi possivel confirmar esta reserva.'),
    });
  }

  // Cancela a reserva de um slot ocupado (dono da reserva ou admin, o backend valida a permissao)
  cancelar(slot: Slot): void {
    if (!slot.reserva?.id) {
      return;
    }

    this.erro.set(null);
    this.reservaService.cancelar(slot.reserva.id).subscribe({
      next: () => {
        this.carregarDisponibilidade();
        this.alterou.emit();
      },
      error: () => {
        this.erro.set('Nao foi possivel cancelar esta reserva.');
      },
    });
  }
}
