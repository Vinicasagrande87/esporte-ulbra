// Guard funcional: bloqueia o acesso as rotas de admin para quem nao tem esse papel
// Deve ser usado sempre junto com o authGuard (que garante que ha um usuario logado)
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService); // servico que sabe o papel do usuario logado
  const router = inject(Router); // roteador, para redirecionar quando bloquear

  if (authService.ehAdmin()) {
    return true; // usuario e admin, pode acessar a rota
  }

  router.navigate(['/cliente']); // cliente comum tentando acessar area de admin: manda para a area dele
  return false; // bloqueia a navegacao original
};
