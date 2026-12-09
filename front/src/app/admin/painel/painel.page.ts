// Painel inicial da equipe: pedidos do site aguardando confirmacao, reservas de hoje e, para o
// admin, os numeros do mes (faturamento, gastos, lucro, a receber)
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { PainelService } from '../../core/services/gestao.service';
import { AuthService } from '../../core/services/auth.service';
import { Painel } from '../../core/models/gestao.model';
import { ReservaAcoesComponent } from '../componentes/reserva-acoes.component';
import { dataCurta, mensagemErro, mesPorExtenso, moeda } from '../../shared/formatos';

@Component({
  selector: 'app-painel',
  standalone: true,
  imports: [CommonModule, RouterLink, IonicModule, ReservaAcoesComponent],
  templateUrl: './painel.page.html',
})
export class PainelPage {
  private painelService = inject(PainelService);
  usuario = inject(AuthService).usuario;

  painel = signal<Painel | null>(null);
  erro = signal<string | null>(null);

  moeda = moeda;
  dataCurta = dataCurta;
  mesPorExtenso = mesPorExtenso;

  // ionViewWillEnter: recarrega sempre que a tela volta a aparecer (o Ionic reaproveita a pagina)
  ionViewWillEnter(): void {
    this.carregar();
  }

  carregar(evento?: CustomEvent): void {
    this.painelService.obter().subscribe({
      next: (painel) => {
        this.painel.set(painel);
        this.erro.set(null);
        (evento?.target as HTMLIonRefresherElement | undefined)?.complete();
      },
      error: (erro) => {
        this.erro.set(mensagemErro(erro, 'Não foi possível carregar o painel.'));
        (evento?.target as HTMLIonRefresherElement | undefined)?.complete();
      },
    });
  }
}
