// Historico de alteracoes (admin): quem fez o que e quando (reservas, precos, horarios, equipe...)
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { HistoricoService } from '../../core/services/gestao.service';
import { RegistroHistorico } from '../../core/models/gestao.model';

@Component({
  selector: 'app-historico',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './historico.page.html',
})
export class HistoricoPage {
  private historicoService = inject(HistoricoService);

  registros = signal<RegistroHistorico[]>([]);
  pagina = 1;
  busca = '';
  temMais = signal(false);

  ionViewWillEnter(): void {
    this.buscar();
  }

  buscar(): void {
    this.pagina = 1;
    this.historicoService.listar(1, this.busca).subscribe((r) => {
      this.registros.set(r);
      this.temMais.set(r.length === 50);
    });
  }

  maisAntigos(): void {
    this.pagina++;
    this.historicoService.listar(this.pagina, this.busca).subscribe((r) => {
      this.registros.set([...this.registros(), ...r]);
      this.temMais.set(r.length === 50);
    });
  }

  // created_at vem em UTC: mostra no horario de Brasilia
  quando(registro: RegistroHistorico): string {
    const texto = String(registro.created_at);
    const data = new Date(texto.includes('T') || texto.includes('Z') || texto.includes('+') ? texto : `${texto.replace(' ', 'T')}Z`);
    return data.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
  }
}
