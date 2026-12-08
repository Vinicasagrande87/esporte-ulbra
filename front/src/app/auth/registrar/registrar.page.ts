// Tela de cadastro publico: sempre cria um usuario com role "cliente" (regra aplicada no backend)
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-registrar',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, IonicModule],
  templateUrl: './registrar.page.html',
  styleUrl: './registrar.page.scss',
})
export class RegistrarPage {
  erro = signal<string | null>(null); // mensagem de erro do cadastro (ex: email ja usado)
  carregando = signal(false); // controla o estado do botao durante a chamada a API

  // inject() permite montar o formulario ja na declaracao do campo, antes do construtor rodar
  private fb = inject(NonNullableFormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  formulario = this.fb.group({
    nome: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    telefone: ['', [Validators.required]], // obrigatorio: e por ele que o admin combina o sinal
    senha: ['', [Validators.required, Validators.minLength(6)]], // exige um minimo de seguranca
  });

  // Executado ao submeter o formulario de cadastro
  cadastrar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched(); // exibe as mensagens de validacao no template
      return;
    }

    this.erro.set(null);
    this.carregando.set(true);

    const { nome, email, telefone, senha } = this.formulario.getRawValue();

    this.authService.registrar(nome, email, senha, telefone).subscribe({
      next: () => {
        this.carregando.set(false);
        // Volta para onde a pessoa estava (ex: a quadra que ia reservar); senao, area do cliente
        const retorno = this.route.snapshot.queryParamMap.get('returnUrl');
        this.router.navigateByUrl(retorno?.startsWith('/') ? retorno : '/cliente'); // cadastro publico sempre gera um cliente
      },
      error: (erro) => {
        this.carregando.set(false);
        // 409 = email ja cadastrado; qualquer outro erro cai numa mensagem generica
        this.erro.set(erro.status === 409 ? 'Ja existe uma conta com este email.' : 'Nao foi possivel cadastrar. Tente novamente.');
      },
    });
  }
}
