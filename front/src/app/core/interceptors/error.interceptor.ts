// Interceptor funcional: trata erros de autenticacao de forma centralizada
import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router'; // usado para redirecionar ao login quando a sessao expira
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

// Funcao chamada pelo Angular para cada requisicao HTTP feita pela aplicacao
export const errorInterceptor: HttpInterceptorFn = (requisicao, proximo) => {
  const authService = inject(AuthService); // servico de autenticacao, para fazer logout
  const router = inject(Router); // roteador, para redirecionar o usuario

  return proximo(requisicao).pipe(
    catchError((erro) => {
      // 401 = token invalido ou expirado: desloga o usuario e manda de volta para o login
      if (erro.status === 401) {
        authService.logout(); // limpa a sessao local, que ja nao vale mais
        router.navigate(['/admin/login']); // volta o usuario para a tela de login da equipe
      }
      return throwError(() => erro); // repassa o erro para quem chamou tratar (ex: exibir um toast)
    })
  );
};
