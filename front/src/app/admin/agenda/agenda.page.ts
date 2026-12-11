// Agenda em grade da equipe: quadras nas colunas, horarios de 1h nas linhas, cores por situacao.
// Clicar numa reserva abre o detalhe com as acoes; clicar num horario livre abre o formulario para
// lancar uma reserva (avulsa com nome/telefone, ou de mensalista), ja confirmada.
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { ReservaService } from '../../core/services/reserva.service';
import { MensalistaService } from '../../core/services/gestao.service';
import { AgendaDia, ColunaAgenda, Reserva, SlotHorario } from '../../core/models/reserva.model';
import { Mensalista } from '../../core/models/gestao.model';
import { ReservaAcoesComponent } from '../componentes/reserva-acoes.component';
import { dataCurta, hojeISO, mensagemErro, moeda, somarDias } from '../../shared/formatos';

interface NovaReservaForm {
  coluna: ColunaAgenda;
  horaInicio: string;
  duracao: number; // horas
  tipo: 'avulso' | 'mensalista';
  nome: string;
  telefone: string;
  mensalistaId: number | null;
  valor: number | null;
  observacao: string;
}

@Component({
  selector: 'app-agenda',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, ReservaAcoesComponent],
  templateUrl: './agenda.page.html',
  styleUrl: './agenda.page.scss',
})
export class AgendaPage {
  private reservaService = inject(ReservaService);
  private mensalistaService = inject(MensalistaService);

  data = signal(hojeISO());
  agenda = signal<AgendaDia | null>(null);
  carregando = signal(false);
  erro = signal<string | null>(null);

  mensalistas = signal<Mensalista[]>([]);
  reservaAberta = signal<Reserva | null>(null);
  nova = signal<NovaReservaForm | null>(null);
  salvando = signal(false);
  erroNova = signal<string | null>(null);

  moeda = moeda;
  dataCurta = dataCurta;

  // Linhas da grade: todos os horarios de inicio que existem em alguma quadra aberta no dia
  linhas = computed(() => {
    const horas = new Set<string>();
    for (const coluna of this.agenda()?.colunas ?? []) {
      coluna.slots.forEach((s) => horas.add(s.hora_inicio));
    }
    return [...horas].sort();
  });

  ionViewWillEnter(): void {
    this.carregar();
    this.mensalistaService.listar().subscribe((lista) => this.mensalistas.set(lista.filter((m) => m.ativo)));
    this.reservaService.marcarVisualizadas().subscribe({ error: () => undefined }); // zera o aviso de pedidos novos
  }

  mudarDia(dias: number): void {
    this.data.set(somarDias(this.data(), dias));
    this.carregar();
  }

  irPara(data: string | null | undefined): void {
    if (!data) return;
    this.data.set(data);
    this.carregar();
  }

  hoje(): void {
    this.irPara(hojeISO());
  }

  carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.reservaService.agenda(this.data()).subscribe({
      next: (agenda) => {
        this.agenda.set(agenda);
        this.carregando.set(false);
        // mantem o detalhe aberto atualizado depois de uma acao
        const aberta = this.reservaAberta();
        if (aberta) {
          const atual = agenda.colunas.flatMap((c) => c.reservas).find((r) => r.id === aberta.id);
          this.reservaAberta.set(atual ?? null);
        }
      },
      error: (erro) => {
        this.erro.set(mensagemErro(erro, 'Não foi possível carregar a agenda.'));
        this.carregando.set(false);
      },
    });
  }

  slot(coluna: ColunaAgenda, hora: string): SlotHorario | undefined {
    return coluna.slots.find((s) => s.hora_inicio === hora);
  }

  // A reserva comeca neste horario? (para escrever o nome so na primeira celula de uma reserva longa)
  comecaAqui(slot: SlotHorario): boolean {
    return !!slot.reserva && slot.reserva.hora_inicio <= slot.hora_inicio && slot.reserva.hora_inicio > this.horaAnterior(slot.hora_inicio);
  }

  private horaAnterior(hora: string): string {
    const h = Number(hora.slice(0, 2)) - 1;
    return `${String(h).padStart(2, '0')}${hora.slice(2)}`;
  }

  clicar(coluna: ColunaAgenda, slot: SlotHorario | undefined): void {
    if (!slot || slot.evento) return; // horario de evento: gerenciado na tela Eventos
    if (slot.reserva) {
      this.reservaAberta.set(slot.reserva);
      return;
    }
    this.erroNova.set(null);
    this.nova.set({
      coluna,
      horaInicio: slot.hora_inicio,
      duracao: 1,
      tipo: 'avulso',
      nome: '',
      telefone: '',
      mensalistaId: null,
      valor: null,
      observacao: '',
    });
  }

  // Quantas horas livres seguidas existem a partir do horario clicado (limita a duracao)
  duracoesPossiveis(form: NovaReservaForm): number[] {
    const slots = form.coluna.slots;
    const inicio = slots.findIndex((s) => s.hora_inicio === form.horaInicio);
    const opcoes: number[] = [];
    for (let i = inicio; i < slots.length && !slots[i].reserva && !slots[i].evento; i++) {
      opcoes.push(i - inicio + 1);
    }
    return opcoes;
  }

  horaFim(form: NovaReservaForm): string {
    const slots = form.coluna.slots;
    const inicio = slots.findIndex((s) => s.hora_inicio === form.horaInicio);
    return slots[inicio + form.duracao - 1]?.hora_fim ?? form.horaInicio;
  }

  valorTabela(form: NovaReservaForm): number {
    const slots = form.coluna.slots;
    const inicio = slots.findIndex((s) => s.hora_inicio === form.horaInicio);
    return slots.slice(inicio, inicio + form.duracao).reduce((soma, s) => soma + Number(s.valor), 0);
  }

  salvarNova(): void {
    const form = this.nova();
    if (!form) return;
    this.salvando.set(true);
    this.erroNova.set(null);
    this.reservaService
      .criar({
        quadra_id: form.coluna.quadra.id,
        data: this.data(),
        hora_inicio: form.horaInicio,
        hora_fim: this.horaFim(form),
        ...(form.tipo === 'mensalista' ? { mensalista_id: form.mensalistaId } : { nome: form.nome, telefone: form.telefone }),
        valor_cobrado: form.valor === null || (form.valor as unknown) === '' ? null : Number(form.valor),
        observacao: form.observacao || undefined,
      })
      .subscribe({
        next: () => {
          this.salvando.set(false);
          this.nova.set(null);
          this.carregar();
        },
        error: (erro) => {
          this.salvando.set(false);
          this.erroNova.set(mensagemErro(erro));
        },
      });
  }

  aoAlterarReserva(): void {
    this.carregar();
  }
}
