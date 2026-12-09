// Minha conta: dados do usuario logado, troca de senha e sair
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';
import { mensagemErro } from '../../shared/formatos';

@Component({
  selector: 'app-conta',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './conta.page.html',
})
export class ContaPage {
  private authService = inject(AuthService);
  private router = inject(Router);

  usuario = this.authService.usuario;
  senhaAtual = '';
  novaSenha = '';
  confirmacao = '';
  mensagem = signal<string | null>(null);
  erro = signal<string | null>(null);

  trocarSenha(): void {
    this.mensagem.set(null);
    this.erro.set(null);
    if (this.novaSenha !== this.confirmacao) {
      this.erro.set('A confirmação não bate com a nova senha.');
      return;
    }
    this.authService.trocarSenha(this.senhaAtual, this.novaSenha).subscribe({
      next: () => {
        this.senhaAtual = this.novaSenha = this.confirmacao = '';
        this.mensagem.set('Senha alterada.');
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  sair(): void {
    this.authService.logout();
    this.router.navigateByUrl('/admin/login');
  }
}
