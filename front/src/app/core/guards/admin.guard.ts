// Guard funcional: telas so do admin (precos, horarios, financeiro, relatorios, equipe...).
// Funcionario que tentar abrir uma delas volta para o painel. Usar sempre depois do authGuard.
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const adminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  return authService.ehAdmin() ? true : router.createUrlTree(['/admin/painel']);
};
