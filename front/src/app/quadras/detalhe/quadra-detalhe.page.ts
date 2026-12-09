// Pagina publica de uma quadra: o cliente escolhe o dia, ve os horarios livres com o valor de cada
// um, seleciona um ou mais horarios seguidos e pede a reserva informando nome completo e telefone.
// Nao existe conta de cliente: depois do pedido ele vai para /reserva/:codigo acompanhar.
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../core/services/quadra.service';
import { ReservaService } from '../../core/services/reserva.service';
import { ConfiguracaoService } from '../../core/services/configuracao.service';
import { Quadra } from '../../core/models/quadra.model';
import { Disponibilidade, SlotHorario } from '../../core/models/reserva.model';
import { FotoEsporteComponent } from '../../shared/foto-esporte/foto-esporte.component';
import { DIAS_SEMANA_CURTO, dataCurta, diaDaSemana, hojeISO, mensagemErro, moeda, somarDias } from '../../shared/formatos';
import { nomeEsporte } from '../../shared/esporte-visual';

// Quantos dias aparecem na faixa de escolha rapida (o resto pelo campo "outra data")
const DIAS_NA_FAIXA = 14;

@Component({
  selector: 'app-quadra-detalhe',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonicModule, FotoEsporteComponent],
  templateUrl: './quadra-detalhe.page.html',
  styleUrl: './quadra-detalhe.page.scss',
})
export class QuadraDetalhePage implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private quadraService = inject(QuadraService);
  private reservaService = inject(ReservaService);
  private configuracaoService = inject(ConfiguracaoService);

  quadra = signal<Quadra | null>(null);
  percentualSinal = signal(0);

  hoje = hojeISO();
  dias = Array.from({ length: DIAS_NA_FAIXA }, (_, i) => somarDias(this.hoje, i));
  dataSelecionada = signal(this.hoje);

  disponibilidade = signal<Disponibilidade | null>(null);
  carregando = signal(false);
  erroAgenda = signal<string | null>(null);

  // Horarios escolhidos: sempre um bloco continuo (indices na lista de slots do dia)
  inicioSelecao = signal<number | null>(null);
  fimSelecao = signal<number | null>(null);

  // Etapa do formulario de dados do cliente
  preenchendoDados = signal(false);
  nome = '';
  telefone = '';
  enviando = signal(false);
  erroEnvio = signal<string | null>(null);

  // Formatadores expostos ao template
  moeda = moeda;
  nomeEsporte = nomeEsporte;
  dataCurta = dataCurta;

  slotsVisiveis = computed(() => (this.disponibilidade()?.slots ?? []).filter((s) => !s.passado));

  selecionados = computed<SlotHorario[]>(() => {
    const ini = this.inicioSelecao();
    const fim = this.fimSelecao();
    if (ini === null || fim === null) return [];
    return this.slotsVisiveis().slice(ini, fim + 1);
  });

  resumo = computed(() => {
    const slots = this.selecionados();
    if (!slots.length) return null;
    const total = slots.reduce((soma, s) => soma + Number(s.valor), 0);
    return {
      horaInicio: slots[0].hora_inicio,
      horaFim: slots[slots.length - 1].hora_fim,
      horas: slots.length,
      total,
      sinal: Math.round(total * this.percentualSinal()) / 100,
    };
  });

  // Menor valor/hora do dia (para "a partir de")
  menorValor = computed(() => {
    const valores = (this.disponibilidade()?.slots ?? []).map((s) => Number(s.valor));
    return valores.length ? Math.min(...valores) : Number(this.quadra()?.valor_hora ?? 0);
  });

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    this.quadraService.buscar(id).subscribe((quadra) => {
      this.quadra.set(quadra);
      this.carregarDia();
    });
    this.configuracaoService.obter().subscribe((config) => this.percentualSinal.set(Number(config.percentual_sinal)));
  }

  rotuloDia(data: string): { semana: string; dia: string; mes: string } {
    const [, mes, dia] = data.split('-');
    const semana = data === this.hoje ? 'hoje' : DIAS_SEMANA_CURTO[diaDaSemana(data)];
    return { semana, dia, mes };
  }

  escolherDia(data: string | null | undefined): void {
    if (!data || data < this.hoje) return;
    this.dataSelecionada.set(data);
    this.carregarDia();
  }

  carregarDia(): void {
    const quadra = this.quadra();
    if (!quadra) return;
    this.limparSelecao();
    this.carregando.set(true);
    this.erroAgenda.set(null);
    this.reservaService.disponibilidade(quadra.id, this.dataSelecionada()).subscribe({
      next: (dados) => {
        this.disponibilidade.set(dados);
        this.carregando.set(false);
      },
      error: (erro) => {
        this.erroAgenda.set(mensagemErro(erro, 'Não foi possível carregar os horários.'));
        this.carregando.set(false);
      },
    });
  }

  estaSelecionado(indice: number): boolean {
    const ini = this.inicioSelecao();
    const fim = this.fimSelecao();
    return ini !== null && fim !== null && indice >= ini && indice <= fim;
  }

  // Clique num horario livre: comeca uma selecao, estende o bloco (se for vizinho) ou recomeca.
  // Clicar na ponta do bloco tira aquele horario.
  alternarSlot(indice: number): void {
    const slots = this.slotsVisiveis();
    if (!slots[indice]?.livre) return;
    this.erroEnvio.set(null);

    const ini = this.inicioSelecao();
    const fim = this.fimSelecao();
    if (ini === null || fim === null) {
      this.inicioSelecao.set(indice);
      this.fimSelecao.set(indice);
    } else if (indice === ini && indice === fim) {
      this.limparSelecao();
    } else if (indice === ini) {
      this.inicioSelecao.set(ini + 1);
    } else if (indice === fim) {
      this.fimSelecao.set(fim - 1);
    } else if (indice === fim + 1) {
      this.fimSelecao.set(indice);
    } else if (indice === ini - 1) {
      this.inicioSelecao.set(indice);
    } else {
      this.inicioSelecao.set(indice);
      this.fimSelecao.set(indice);
    }
  }

  limparSelecao(): void {
    this.inicioSelecao.set(null);
    this.fimSelecao.set(null);
    this.preenchendoDados.set(false);
  }

  continuar(): void {
    this.preenchendoDados.set(true);
    setTimeout(() => document.getElementById('dados-cliente')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  }

  // Formata o telefone enquanto digita: (51) 99999-9999
  aoDigitarTelefone(valor: string): void {
    const d = String(valor || '').replace(/\D/g, '').slice(0, 11);
    let formatado = d;
    if (d.length > 2) formatado = `(${d.slice(0, 2)}) ${d.slice(2)}`;
    if (d.length > 7) formatado = `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(d.length - 4)}`;
    this.telefone = formatado;
  }

  get nomeValido(): boolean {
    return this.nome.trim().split(/\s+/).length >= 2 && this.nome.trim().length >= 5;
  }

  get telefoneValido(): boolean {
    const d = this.telefone.replace(/\D/g, '');
    return d.length >= 10 && d.length <= 11;
  }

  enviar(): void {
    const quadra = this.quadra();
    const resumo = this.resumo();
    if (!quadra || !resumo || !this.nomeValido || !this.telefoneValido) return;

    this.enviando.set(true);
    this.erroEnvio.set(null);
    this.reservaService
      .criarPublica({
        quadra_id: quadra.id,
        data: this.dataSelecionada(),
        hora_inicio: resumo.horaInicio,
        hora_fim: resumo.horaFim,
        nome: this.nome.trim(),
        telefone: this.telefone,
      })
      .subscribe({
        next: (reserva) => {
          this.enviando.set(false);
          this.router.navigate(['/reserva', reserva.codigo], { queryParams: { nova: 1 } });
        },
        error: (erro) => {
          this.enviando.set(false);
          this.erroEnvio.set(mensagemErro(erro, 'Não foi possível enviar o pedido. Tente novamente.'));
          if (erro.status === 409) this.carregarDia(); // alguem pegou o horario antes: atualiza a grade
        },
      });
  }
}
