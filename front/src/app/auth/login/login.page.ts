// Tela de login: autentica o usuario e redireciona para a area de admin ou cliente conforme o role
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common'; // fornece diretivas basicas como *ngIf usadas no template
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms'; // formulario reativo
import { ActivatedRoute, Router, RouterLink } from '@angular/router'; // navegacao apos o login e link para o cadastro
import { IonicModule } from '@ionic/angular'; // componentes visuais ion-*
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, IonicModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  // Mensagem de erro exibida quando o login falha (email/senha invalidos, servidor fora do ar, etc.)
  erro = signal<string | null>(null);

  // Controla o estado de carregamento do botao, para nao deixar o usuario clicar duas vezes
  carregando = signal(false);

  // inject() e usado no lugar do parametro de construtor para poder criar o formulario
  // ja na declaracao do campo, sem depender da ordem de inicializacao do construtor
  private fb = inject(NonNullableFormBuilder); // fabrica de formularios cujos controles nunca sao null
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  // Para onde voltar depois do login (ex: a quadra que o visitante tentou reservar)
  returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');

  // Formulario reativo com validacao basica de preenchimento obrigatorio
  formulario = this.fb.group({
    email: ['', [Validators.required, Validators.email]], // precisa ser um email valido
    senha: ['', [Validators.required]], // apenas obrigatorio, sem regra de tamanho no front
  });

  // Executado ao submeter o formulario de login
  entrar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched(); // forca a exibicao das mensagens de validacao no template
      return; // nao envia o formulario invalido
    }

    this.erro.set(null); // limpa erro de uma tentativa anterior
    this.carregando.set(true); // desabilita o botao enquanto espera a resposta

    const { email, senha } = this.formulario.getRawValue(); // pega os valores digitados

    this.authService.login(email!, senha!).subscribe({
      next: (resposta) => {
        this.carregando.set(false);
        // Redireciona para a area correta conforme o papel do usuario autenticado
        // (cliente volta para a pagina de onde veio, se veio de uma)
        const voltar = this.returnUrl?.startsWith('/') ? this.returnUrl : null;
        const destino = resposta.usuario.role === 'admin' ? '/admin' : voltar ?? '/cliente';
        this.router.navigateByUrl(destino);
      },
      error: () => {
        this.carregando.set(false);
        this.erro.set('Email ou senha invalidos.'); // mensagem generica, sem expor detalhe do backend
      },
    });
  }
}
