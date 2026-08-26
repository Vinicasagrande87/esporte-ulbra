// Componente compartilhado entre cliente e admin: mostra um calendario mensal para escolher o dia
// e, abaixo, a grade de horarios daquele dia (livre / ocupado / em manutencao) para uma quadra.
// O cliente ve e reserva horarios livres; o admin ve todas as reservas e pode cancelar qualquer uma.
import { Component, EventEmitter, Input, OnChanges, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; // usado pelo ngModel do ion-select
import { AlertController, IonicModule } from '@ionic/angular';
import { Quadra } from '../../core/models/quadra.model';
import { Reserva, VisitanteReserva } from '../../core/models/reserva.model';
import { ReservaService } from '../../core/services/reserva.service';
import { AuthService } from '../../core/services/auth.service';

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
  reserva?: Reserva; // presente quando o slot esta ocupado, para permitir cancelar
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

  constructor(
    private reservaService: ReservaService,
    private authService: AuthService,
    private alertController: AlertController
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
  private montarSlots(ocupados: Reserva[], emManutencao: boolean): Slot[] {
    const usuarioLogado = this.authService.usuario();
    const slots: Slot[] = [];

    for (let hora = HORA_ABERTURA; hora < HORA_FECHAMENTO; hora++) {
      const horaInicio = `${String(hora).padStart(2, '0')}:00`; // ex: "07:00"
      const horaFim = `${String(hora + 1).padStart(2, '0')}:00`; // ex: "08:00"

      if (emManutencao) {
        slots.push({ horaInicio, horaFim, situacao: 'manutencao' });
        continue; // dia inteiro bloqueado, nao ha o que cruzar com reservas
      }

      // Procura uma reserva que ocupe este slot especifico (mesmo horario de inicio)
      const reservaDoSlot = ocupados.find((r) => r.hora_inicio === horaInicio);

      if (!reservaDoSlot) {
        slots.push({ horaInicio, horaFim, situacao: 'livre' });
      } else {
        const ehMinha = reservaDoSlot.usuario_id === usuarioLogado?.id;
        slots.push({ horaInicio, horaFim, situacao: ehMinha ? 'minha' : 'ocupada', reserva: reservaDoSlot });
      }
    }

    return slots;
  }

  // Clica em um slot livre para reservar. Reservar NAO exige login: quem esta logado reserva
  // direto (a conta ja identifica quem e); quem nao esta logado informa os dados de contato
  // na hora, num formulario simples, e a reserva e criada do mesmo jeito (regra de negocio 8).
  reservar(slot: Slot): void {
    if (slot.situacao !== 'livre' || !this.quadraSelecionadaId()) {
      return; // so reserva slot livre, com quadra escolhida
    }

    if (this.authService.usuario()) {
      this.criarReserva(slot); // ja logado: sabe quem e, reserva direto
    } else {
      this.abrirFormularioVisitante(slot); // sem login: pede nome/telefone/email/endereco antes
    }
  }

  // Mostra um alerta com os campos de contato do visitante (sem login) antes de reservar
  private async abrirFormularioVisitante(slot: Slot): Promise<void> {
    const alerta = await this.alertController.create({
      header: 'Seus dados para reservar',
      message: `${slot.horaInicio} - ${slot.horaFim}`,
      inputs: [
        { name: 'nome', type: 'text', placeholder: 'Nome completo' },
        { name: 'telefone', type: 'tel', placeholder: 'Telefone para contato' },
        { name: 'email', type: 'email', placeholder: 'Email' },
        { name: 'endereco', type: 'text', placeholder: 'Endereço' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Reservar',
          handler: (dados: VisitanteReserva) => {
            if (!dados.nome || !dados.telefone || !dados.email || !dados.endereco) {
              this.erro.set('Preencha nome, telefone, email e endereço para reservar.');
              return false; // mantem o alerta aberto ate preencher tudo
            }
            this.criarReserva(slot, dados);
            return true;
          },
        },
      ],
    });

    await alerta.present();
  }

  // Cria a reserva de fato: com o visitante informado (sem login) ou como o usuario logado
  private criarReserva(slot: Slot, visitante?: VisitanteReserva): void {
    const quadraId = this.quadraSelecionadaId();
    if (!quadraId) {
      return;
    }

    this.erro.set(null);
    this.reservaService
      .criar({
        quadra_id: quadraId,
        data: this.dataFormatada(),
        hora_inicio: slot.horaInicio,
        hora_fim: slot.horaFim,
        ...visitante,
      })
      .subscribe({
        next: () => {
          this.carregarDisponibilidade(); // atualiza a grade com o novo horario ocupado
          this.alterou.emit(); // avisa a pagina-pai (ex: atualizar "minhas reservas")
        },
        error: (erro) => {
          // 409 = conflito de horario (outra pessoa reservou entre a busca e o clique)
          this.erro.set(erro.status === 409 ? 'Este horario acabou de ser reservado por outra pessoa.' : 'Nao foi possivel reservar. Tente novamente.');
        },
      });
  }

  // Cancela a reserva de um slot ocupado (dono da reserva ou admin, o backend valida a permissao)
  cancelar(slot: Slot): void {
    if (!slot.reserva) {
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
