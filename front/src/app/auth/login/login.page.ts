// Login da equipe (/admin/login): admin e funcionarios. Nao ha link para esta tela no site publico;
// quem e da equipe acessa direto pelo endereco. O cliente nao tem conta.
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';
import { LogoUlbraComponent } from '../../shared/logo-ulbra/logo-ulbra.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, IonicModule, LogoUlbraComponent],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  erro = signal<string | null>(null);
  carregando = signal(false);
  mostrarSenha = signal(false);

  private fb = inject(NonNullableFormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  // Pagina da area da equipe que o usuario tentou abrir antes de logar
  voltar = this.route.snapshot.queryParamMap.get('voltar');

  formulario = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required]],
  });

  constructor() {
    if (this.authService.estaLogado()) {
      this.router.navigateByUrl('/admin/painel'); // ja logado: pula o login
    }
  }

  entrar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    this.erro.set(null);
    this.carregando.set(true);
    const { email, senha } = this.formulario.getRawValue();

    this.authService.login(email, senha).subscribe({
      next: () => {
        this.carregando.set(false);
        const destino = this.voltar?.startsWith('/admin') ? this.voltar : '/admin/painel';
        this.router.navigateByUrl(destino);
      },
      error: (falha) => {
        this.carregando.set(false);
        // 429 = trava por excesso de tentativas: mostra o aviso do servidor ("aguarde 15 minutos")
        this.erro.set(falha?.status === 429 ? falha.error?.erro || 'Muitas tentativas. Aguarde 15 minutos.' : 'Email ou senha inválidos.');
      },
    });
  }
}
