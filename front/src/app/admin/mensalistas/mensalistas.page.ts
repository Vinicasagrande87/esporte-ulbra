// Mensalistas: cadastro feito uma vez pela equipe, resumo do mes (reservas, total, pago, a receber)
// e marcacao das datas do mes num calendario (ex: todas as tercas, 20h-21h, valor combinado).
import { Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { forkJoin } from 'rxjs';
import { MensalistaService } from '../../core/services/gestao.service';
import { QuadraService } from '../../core/services/quadra.service';
import { ReservaService } from '../../core/services/reserva.service';
import { Mensalista } from '../../core/models/gestao.model';
import { Quadra } from '../../core/models/quadra.model';
import { Reserva, ResultadoLote } from '../../core/models/reserva.model';
import { ReservaAcoesComponent } from '../componentes/reserva-acoes.component';
import {
  DIAS_SEMANA,
  DIAS_SEMANA_CURTO,
  dataBR,
  diaDaSemana,
  diasDoMes,
  hojeISO,
  mensagemErro,
  mesPorExtenso,
  moeda,
  somarMeses,
  telefoneBR,
} from '../../shared/formatos';

// Horarios oferecidos nos selects de inicio/fim (de meia em meia hora)
const HORARIOS = Array.from({ length: 37 }, (_, i) => {
  const minutos = 6 * 60 + i * 30; // 06:00 ate 24:00
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${minutos % 60 ? '30' : '00'}`;
});

@Component({
  selector: 'app-mensalistas',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule, ReservaAcoesComponent],
  templateUrl: './mensalistas.page.html',
  styleUrl: './mensalistas.page.scss',
})
export class MensalistasPage {
  private mensalistaService = inject(MensalistaService);
  private quadraService = inject(QuadraService);
  private reservaService = inject(ReservaService);

  mes = signal(hojeISO().slice(0, 7));
  mensalistas = signal<Mensalista[]>([]);
  quadras = signal<Quadra[]>([]);
  erro = signal<string | null>(null);
  hoje = hojeISO();

  // cadastro / edicao
  formulario = { id: null as number | null, nome: '', telefone: '', observacao: '' };
  mostrandoFormulario = signal(false);
  salvando = signal(false);
  erroFormulario = signal<string | null>(null);

  // marcar datas
  marcando = signal<Mensalista | null>(null);
  lote = { quadraId: null as number | null, horaInicio: '20:00', horaFim: '21:00', valor: null as number | null };
  datasEscolhidas = signal<Set<string>>(new Set());
  resultadoLote = signal<ResultadoLote | null>(null);
  erroLote = signal<string | null>(null);

  // reservas do mes de um mensalista
  vendo = signal<Mensalista | null>(null);
  reservasDoMes = signal<Reserva[]>([]);

  horarios = HORARIOS;
  diasSemana = DIAS_SEMANA;
  moeda = moeda;
  dataBR = dataBR;
  telefoneBR = telefoneBR;
  mesPorExtenso = mesPorExtenso;

  // Calendario do mes: semanas com 7 posicoes (null = fora do mes)
  semanas = computed(() => {
    const dias = diasDoMes(this.mes());
    const celulas: (string | null)[] = Array(diaDaSemana(dias[0])).fill(null).concat(dias);
    while (celulas.length % 7) celulas.push(null);
    const semanas: (string | null)[][] = [];
    for (let i = 0; i < celulas.length; i += 7) semanas.push(celulas.slice(i, i + 7));
    return semanas;
  });

  diasSemanaCurto = DIAS_SEMANA_CURTO;

  totais = computed(() =>
    this.mensalistas().reduce(
      (t, m) => ({ total: t.total + (m.total_mes ?? 0), pago: t.pago + (m.pago_mes ?? 0), receber: t.receber + (m.a_receber_mes ?? 0) }),
      { total: 0, pago: 0, receber: 0 }
    )
  );

  ionViewWillEnter(): void {
    this.carregar();
    this.quadraService.listar().subscribe((q) => this.quadras.set(q.filter((x) => x.ativa)));
  }

  mudarMes(quantidade: number): void {
    this.mes.set(somarMeses(this.mes(), quantidade));
    this.datasEscolhidas.set(new Set());
    this.carregar();
    if (this.vendo()) this.verReservas(this.vendo()!);
  }

  carregar(): void {
    this.mensalistaService.listar(this.mes()).subscribe({
      next: (lista) => this.mensalistas.set(lista),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  // ---------------------------------------------------------------- cadastro
  novo(): void {
    this.formulario = { id: null, nome: '', telefone: '', observacao: '' };
    this.erroFormulario.set(null);
    this.mostrandoFormulario.set(true);
  }

  editar(m: Mensalista): void {
    this.formulario = { id: m.id, nome: m.nome, telefone: telefoneBR(m.telefone), observacao: m.observacao ?? '' };
    this.erroFormulario.set(null);
    this.mostrandoFormulario.set(true);
  }

  salvar(): void {
    const { id, nome, telefone, observacao } = this.formulario;
    this.salvando.set(true);
    this.erroFormulario.set(null);
    const operacao = id
      ? this.mensalistaService.atualizar(id, { nome, telefone, observacao })
      : this.mensalistaService.criar({ nome, telefone, observacao });
    operacao.subscribe({
      next: () => {
        this.salvando.set(false);
        this.mostrandoFormulario.set(false);
        this.carregar();
      },
      error: (erro) => {
        this.salvando.set(false);
        this.erroFormulario.set(mensagemErro(erro));
      },
    });
  }

  alternarAtivo(m: Mensalista): void {
    this.mensalistaService.atualizar(m.id, { ativo: !m.ativo }).subscribe({
      next: () => this.carregar(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  // ---------------------------------------------------------------- marcar datas
  abrirMarcacao(m: Mensalista): void {
    this.marcando.set(m);
    this.lote = { quadraId: this.quadras()[0]?.id ?? null, horaInicio: '20:00', horaFim: '21:00', valor: null };
    this.datasEscolhidas.set(new Set());
    this.resultadoLote.set(null);
    this.erroLote.set(null);
  }

  alternarData(data: string | null): void {
    if (!data || data < this.hoje) return;
    const novo = new Set(this.datasEscolhidas());
    novo.has(data) ? novo.delete(data) : novo.add(data);
    this.datasEscolhidas.set(novo);
  }

  // Marca/desmarca todas as datas futuras do mes que caem num dia da semana
  alternarDiaDaSemana(dia: number): void {
    const datas = diasDoMes(this.mes()).filter((d) => diaDaSemana(d) === dia && d >= this.hoje);
    const novo = new Set(this.datasEscolhidas());
    const todasMarcadas = datas.every((d) => novo.has(d));
    datas.forEach((d) => (todasMarcadas ? novo.delete(d) : novo.add(d)));
    this.datasEscolhidas.set(novo);
  }

  reservarDatas(): void {
    const m = this.marcando();
    if (!m || !this.lote.quadraId) return;
    this.erroLote.set(null);
    this.resultadoLote.set(null);
    this.reservaService
      .criarLote({
        mensalista_id: m.id,
        quadra_id: this.lote.quadraId,
        hora_inicio: this.lote.horaInicio,
        hora_fim: this.lote.horaFim,
        datas: [...this.datasEscolhidas()].sort(),
        valor_cobrado: this.lote.valor === null || (this.lote.valor as unknown) === '' ? null : Number(this.lote.valor),
      })
      .subscribe({
        next: (resultado) => {
          this.resultadoLote.set(resultado);
          this.datasEscolhidas.set(new Set());
          this.carregar();
        },
        error: (erro) => this.erroLote.set(mensagemErro(erro)),
      });
  }

  // ---------------------------------------------------------------- reservas do mes
  verReservas(m: Mensalista): void {
    this.vendo.set(m);
    const dias = diasDoMes(this.mes());
    this.reservaService.listar({ mensalista_id: m.id, data_inicio: dias[0], data_fim: dias[dias.length - 1] }).subscribe((r) => this.reservasDoMes.set(r));
  }

  aposAlterarReserva(): void {
    if (this.vendo()) this.verReservas(this.vendo()!);
    this.carregar();
  }

  marcarTodasPagas(): void {
    const pendentes = this.reservasDoMes().filter((r) => r.status !== 'cancelada' && r.status_pagamento !== 'pago');
    if (!pendentes.length) return;
    forkJoin(pendentes.map((r) => this.reservaService.atualizarPagamento(r.id, 'pago', 'pix'))).subscribe({
      next: () => this.aposAlterarReserva(),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  get naoPagasDoMes(): number {
    return this.reservasDoMes().filter((r) => r.status !== 'cancelada' && r.status_pagamento !== 'pago').length;
  }
}
