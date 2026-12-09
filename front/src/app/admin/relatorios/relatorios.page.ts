// Relatorios (admin): escolhe o periodo e quais relatorios quer (um, varios ou todos) e gera o PDF
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RelatorioService } from '../../core/services/gestao.service';
import { TipoRelatorio } from '../../core/models/relatorio.model';
import { NOMES_RELATORIOS, gerarPdf } from './gerar-pdf';
import { diasDoMes, hojeISO, mensagemErro, somarMeses } from '../../shared/formatos';

const TIPOS = Object.keys(NOMES_RELATORIOS) as TipoRelatorio[];

@Component({
  selector: 'app-relatorios',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './relatorios.page.html',
})
export class RelatoriosPage {
  private relatorioService = inject(RelatorioService);

  tipos = TIPOS;
  nomes = NOMES_RELATORIOS;
  escolhidos = signal<Set<TipoRelatorio>>(new Set(TIPOS));
  dataInicio = '';
  dataFim = '';
  gerando = signal(false);
  erro = signal<string | null>(null);

  constructor() {
    this.esteMes();
  }

  private usarMes(mes: string): void {
    const dias = diasDoMes(mes);
    this.dataInicio = dias[0];
    this.dataFim = dias[dias.length - 1];
  }

  esteMes(): void {
    this.usarMes(hojeISO().slice(0, 7));
  }

  mesPassado(): void {
    this.usarMes(somarMeses(hojeISO().slice(0, 7), -1));
  }

  esteAno(): void {
    const ano = hojeISO().slice(0, 4);
    this.dataInicio = `${ano}-01-01`;
    this.dataFim = `${ano}-12-31`;
  }

  alternar(tipo: TipoRelatorio): void {
    const novo = new Set(this.escolhidos());
    novo.has(tipo) ? novo.delete(tipo) : novo.add(tipo);
    this.escolhidos.set(novo);
  }

  todos(marcar: boolean): void {
    this.escolhidos.set(new Set(marcar ? TIPOS : []));
  }

  gerar(): void {
    const tipos = TIPOS.filter((t) => this.escolhidos().has(t));
    if (!tipos.length || !this.dataInicio || !this.dataFim) return;
    this.gerando.set(true);
    this.erro.set(null);
    this.relatorioService.completo(this.dataInicio, this.dataFim, tipos).subscribe({
      next: async (dados) => {
        try {
          await gerarPdf(dados, tipos);
        } catch {
          this.erro.set('Não foi possível montar o PDF.');
        }
        this.gerando.set(false);
      },
      error: (erro) => {
        this.gerando.set(false);
        this.erro.set(mensagemErro(erro));
      },
    });
  }
}
