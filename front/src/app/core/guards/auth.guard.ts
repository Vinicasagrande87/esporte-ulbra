// Guard funcional: a area /admin exige um usuario da equipe logado (admin ou funcionario)
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = (_rota, estado) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.estaLogado()) {
    return true;
  }

  // Sem login: vai para o login da equipe e volta para a pagina pedida depois de entrar
  return router.createUrlTree(['/admin/login'], { queryParams: { voltar: estado.url } });
};
