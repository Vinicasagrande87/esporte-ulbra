// Quadras (admin): cadastro/edicao, preco base, faixas de preco (ex: noite mais cara) e horario de
// funcionamento por dia da semana. Mudancas de preco/horario valem para as proximas reservas.
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../core/services/quadra.service';
import { HorarioService, PrecoService } from '../../core/services/gestao.service';
import { Quadra } from '../../core/models/quadra.model';
import { DiaHorario, FaixaPreco } from '../../core/models/gestao.model';
import { DIAS_SEMANA, mensagemErro, moeda } from '../../shared/formatos';

type Aba = 'dados' | 'horarios' | 'precos';

// Horarios oferecidos nos selects (de meia em meia hora, ate meia-noite)
const HORARIOS = Array.from({ length: 49 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);

@Component({
  selector: 'app-quadras-admin',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './quadras-admin.page.html',
  styleUrl: './quadras-admin.page.scss',
})
export class QuadrasAdminPage {
  private quadraService = inject(QuadraService);
  private horarioService = inject(HorarioService);
  private precoService = inject(PrecoService);

  quadras = signal<Quadra[]>([]);
  selecionada = signal<Quadra | null>(null);
  aba = signal<Aba>('dados');
  mensagem = signal<string | null>(null);
  erro = signal<string | null>(null);

  // dados da quadra (nova quando id = null)
  dados = { id: null as number | null, nome: '', tipo_esporte: '', valor_hora: 0, descricao: '' };

  // horario semanal
  semana = signal<DiaHorario[]>([]);
  aplicarHorarioTodas = false;

  // faixas de preco
  faixas = signal<FaixaPreco[]>([]);
  novaFaixa = { dias: [1, 2, 3, 4, 5] as number[], horaInicio: '18:00', horaFim: '23:00', valor: null as number | null, todas: false };

  diasSemana = DIAS_SEMANA;
  horarios = HORARIOS;
  moeda = moeda;

  ionViewWillEnter(): void {
    this.carregarQuadras();
  }

  carregarQuadras(selecionarId?: number): void {
    this.quadraService.listar().subscribe((quadras) => {
      this.quadras.set(quadras);
      const alvo = quadras.find((q) => q.id === (selecionarId ?? this.selecionada()?.id)) ?? quadras[0];
      if (alvo && !this.dados.id && this.dados.nome === '') this.selecionar(alvo);
      else if (alvo) this.selecionada.set(alvo);
    });
  }

  private limparMensagens(): void {
    this.mensagem.set(null);
    this.erro.set(null);
  }

  selecionar(quadra: Quadra): void {
    this.limparMensagens();
    this.selecionada.set(quadra);
    this.dados = { id: quadra.id, nome: quadra.nome, tipo_esporte: quadra.tipo_esporte, valor_hora: Number(quadra.valor_hora), descricao: quadra.descricao ?? '' };
    this.carregarHorarios(quadra.id);
    this.carregarFaixas(quadra.id);
  }

  novaQuadra(): void {
    this.limparMensagens();
    this.selecionada.set(null);
    this.aba.set('dados');
    this.dados = { id: null, nome: '', tipo_esporte: '', valor_hora: 0, descricao: '' };
  }

  // ---------------------------------------------------------------- dados
  salvarDados(): void {
    this.limparMensagens();
    const { id, ...campos } = this.dados;
    const operacao = id ? this.quadraService.atualizar(id, campos) : this.quadraService.criar(campos);
    operacao.subscribe({
      next: (quadra) => {
        this.mensagem.set(id ? 'Quadra atualizada.' : 'Quadra cadastrada (aberta todos os dias, 07:00–23:00 — ajuste na aba Horários).');
        this.carregarQuadras(quadra.id);
        this.selecionar(quadra);
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  alternarAtiva(): void {
    const q = this.selecionada();
    if (!q) return;
    this.quadraService.atualizar(q.id, { ativa: !q.ativa }).subscribe({
      next: (quadra) => {
        this.selecionada.set(quadra);
        this.carregarQuadras(quadra.id);
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  // ---------------------------------------------------------------- horarios
  carregarHorarios(quadraId: number): void {
    this.horarioService.listar(quadraId).subscribe((linhas) => {
      this.semana.set(
        DIAS_SEMANA.map((_, dia) => {
          const linha = linhas.find((l) => l.dia_semana === dia);
          return linha
            ? { dia_semana: dia, aberto: true, hora_abertura: linha.hora_abertura, hora_fechamento: linha.hora_fechamento }
            : { dia_semana: dia, aberto: false, hora_abertura: '07:00', hora_fechamento: '23:00' };
        })
      );
    });
  }

  // Copia o horario de segunda para os outros dias uteis (atalho comum)
  copiarSegundaParaSemana(): void {
    const segunda = this.semana()[1];
    this.semana.set(this.semana().map((d) => (d.dia_semana >= 2 && d.dia_semana <= 5 ? { ...segunda, dia_semana: d.dia_semana } : d)));
  }

  salvarHorarios(): void {
    const q = this.selecionada();
    if (!q) return;
    this.limparMensagens();
    this.horarioService.salvarSemana(q.id, this.semana(), this.aplicarHorarioTodas).subscribe({
      next: () => this.mensagem.set(this.aplicarHorarioTodas ? 'Horário salvo em todas as quadras.' : 'Horário salvo.'),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  // ---------------------------------------------------------------- precos
  carregarFaixas(quadraId: number): void {
    this.precoService.listar(quadraId).subscribe((faixas) => this.faixas.set(faixas));
  }

  alternarDiaFaixa(dia: number): void {
    const dias = this.novaFaixa.dias;
    this.novaFaixa.dias = dias.includes(dia) ? dias.filter((d) => d !== dia) : [...dias, dia].sort();
  }

  criarFaixa(): void {
    const q = this.selecionada();
    if (!q || this.novaFaixa.valor === null) return;
    this.limparMensagens();
    this.precoService
      .criar({
        quadra_id: q.id,
        dias_semana: this.novaFaixa.dias,
        hora_inicio: this.novaFaixa.horaInicio,
        hora_fim: this.novaFaixa.horaFim,
        valor_hora: Number(this.novaFaixa.valor),
        aplicar_todas: this.novaFaixa.todas,
      })
      .subscribe({
        next: () => {
          this.mensagem.set('Faixa de preço criada.');
          this.carregarFaixas(q.id);
        },
        error: (erro) => this.erro.set(mensagemErro(erro)),
      });
  }

  removerFaixa(faixa: FaixaPreco): void {
    this.precoService.remover(faixa.id).subscribe({
      next: () => this.carregarFaixas(faixa.quadra_id),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }
}
