// Guard funcional: bloqueia o acesso a rotas que exigem login
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

// Retorna true para liberar a navegacao, ou redireciona para o login caso contrario
export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService); // servico que sabe se ha uma sessao ativa
  const router = inject(Router); // roteador, para redirecionar quando bloquear

  if (authService.estaLogado()) {
    return true; // usuario logado, pode acessar a rota
  }

  router.navigate(['/login']); // usuario nao logado, manda para o login
  return false; // bloqueia a navegacao original
};
