// Aba "Perfil": mostra os dados do usuario logado e permite sair da conta
// Reaproveitada tanto pelo shell do cliente quanto pelo shell do admin
import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-perfil',
  standalone: true,
  imports: [CommonModule, IonicModule],
  templateUrl: './perfil.page.html',
})
export class PerfilPage {
  private authService = inject(AuthService);
  private router = inject(Router);

  // Signal com o usuario logado, exposto direto do AuthService para o template ler
  usuario = this.authService.usuario;

  // Encerra a sessao e volta para a home (tanto para admin quanto cliente)
  sair(): void {
    this.authService.logout();
    this.router.navigateByUrl('/');
  }
}
