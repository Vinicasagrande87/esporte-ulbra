// Arvore de rotas da aplicacao. As paginas de cada aba sao carregadas sob demanda (loadComponent).
// Os shells de tabs (ClienteTabsPage/AdminTabsPage) sao importados de forma direta (nao lazy):
// carrega-los via loadComponent cria uma corrida entre o Ionic montar o <ion-tabs> e o Angular
// terminar de baixar o chunk com o <ion-router-outlet>, o que faz o ion-tabs criar um outlet
// interno proprio (vazio) por cima do nosso, bloqueando cliques na tela toda.
import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { ClienteTabsPage } from './cliente/tabs/tabs.page';
import { AdminTabsPage } from './admin/tabs/tabs.page';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./home/home.page').then((m) => m.HomePage), // landing page publica
  },

  {
    path: 'login',
    loadComponent: () => import('./auth/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'registrar',
    loadComponent: () => import('./auth/registrar/registrar.page').then((m) => m.RegistrarPage),
  },

  // Vitrine publica de quadras: lista + detalhe (preco e agenda), sem exigir login
  {
    path: 'quadras',
    loadComponent: () => import('./quadras/lista/quadras-lista.page').then((m) => m.QuadrasListaPage),
  },
  {
    path: 'quadras/:id',
    loadComponent: () => import('./quadras/detalhe/quadra-detalhe.page').then((m) => m.QuadraDetalhePage),
  },

  {
    path: 'cliente',
    canActivate: [authGuard], // exige estar logado (qualquer role)
    component: ClienteTabsPage,
    children: [
      { path: '', redirectTo: 'agenda', pathMatch: 'full' }, // aba inicial do cliente
      {
        path: 'agenda',
        loadComponent: () => import('./cliente/tabs/agenda/agenda.page').then((m) => m.AgendaPage),
      },
      {
        path: 'minhas-reservas',
        loadComponent: () =>
          import('./cliente/tabs/minhas-reservas/minhas-reservas.page').then((m) => m.MinhasReservasPage),
      },
      {
        path: 'perfil',
        loadComponent: () => import('./shared/perfil/perfil.page').then((m) => m.PerfilPage),
      },
    ],
  },

  {
    path: 'admin',
    canActivate: [authGuard, adminGuard], // exige estar logado E ser admin
    component: AdminTabsPage,
    children: [
      { path: '', redirectTo: 'agenda-geral', pathMatch: 'full' }, // aba inicial do admin
      {
        path: 'agenda-geral',
        loadComponent: () => import('./admin/tabs/agenda-geral/agenda-geral.page').then((m) => m.AgendaGeralPage),
      },
      {
        path: 'quadras',
        loadComponent: () => import('./admin/tabs/quadras/quadras.page').then((m) => m.QuadrasPage),
      },
      {
        path: 'manutencoes',
        loadComponent: () =>
          import('./admin/tabs/manutencoes/manutencoes.page').then((m) => m.ManutencoesPage),
      },
      {
        path: 'relatorios',
        loadComponent: () => import('./admin/tabs/relatorios/relatorios.page').then((m) => m.RelatoriosPage),
      },
      {
        path: 'perfil',
        loadComponent: () => import('./shared/perfil/perfil.page').then((m) => m.PerfilPage),
      },
    ],
  },

  { path: '**', redirectTo: '' }, // qualquer rota desconhecida volta para a home
];
