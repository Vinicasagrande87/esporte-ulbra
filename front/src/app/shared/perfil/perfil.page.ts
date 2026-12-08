// Aba "Perfil": mostra os dados do usuario logado e permite sair da conta
// Reaproveitada tanto pelo shell do cliente quanto pelo shell do admin.
// Para o admin, tambem mostra a configuracao do sinal antecipado (% e chave Pix).
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';
import { ConfiguracaoService } from '../../core/services/configuracao.service';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './perfil.page.html',
})
export class PerfilPage implements OnInit {
  private authService = inject(AuthService);
  private configuracaoService = inject(ConfiguracaoService);
  private router = inject(Router);

  // Signal com o usuario logado, exposto direto do AuthService para o template ler
  usuario = this.authService.usuario;
  ehAdmin = this.authService.ehAdmin;

  // Configuracao do sinal (so admin edita)
  percentualSinal = 0;
  chavePix = '';
  mensagemConfig = signal<string | null>(null);

  ngOnInit(): void {
    if (this.ehAdmin()) {
      this.configuracaoService.obter().subscribe((config) => {
        this.percentualSinal = config.percentual_sinal;
        this.chavePix = config.chave_pix ?? '';
      });
    }
  }

  // Salva o % do sinal e a chave Pix (o novo % vale so para reservas criadas daqui pra frente)
  salvarConfiguracao(): void {
    this.mensagemConfig.set(null);
    this.configuracaoService
      .atualizar({ percentual_sinal: Number(this.percentualSinal), chave_pix: this.chavePix || null })
      .subscribe({
        next: () => this.mensagemConfig.set('Configuracao salva.'),
        error: () => this.mensagemConfig.set('Nao foi possivel salvar. O % deve estar entre 0 e 100.'),
      });
  }

  // Encerra a sessao e volta para a home (tanto para admin quanto cliente)
  sair(): void {
    this.authService.logout();
    this.router.navigateByUrl('/');
  }
}
