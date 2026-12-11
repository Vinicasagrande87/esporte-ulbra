// Arvore de rotas da aplicacao.
// - Site publico (sem login): home, quadras, pagina da quadra (reservar) e acompanhamento da reserva
// - /admin: area da equipe, com login proprio. Nao ha link para ela no site publico.
// As paginas sao carregadas sob demanda (loadComponent). A casca da equipe (AdminShellPage) e
// importada de forma direta: carrega-la via loadComponent cria uma corrida entre o Ionic montar o
// menu/split-pane e o Angular terminar de baixar o chunk com o <ion-router-outlet>.
import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { adminGuard } from './core/guards/admin.guard';
import { AdminShellPage } from './admin/admin-shell.page';

export const routes: Routes = [
  // ---------------------------------------------------------------- site publico
  {
    path: '',
    loadComponent: () => import('./home/home.page').then((m) => m.HomePage),
  },
  {
    path: 'quadras',
    loadComponent: () => import('./quadras/lista/quadras-lista.page').then((m) => m.QuadrasListaPage),
  },
  {
    path: 'quadras/:id',
    loadComponent: () => import('./quadras/detalhe/quadra-detalhe.page').then((m) => m.QuadraDetalhePage),
  },
  {
    path: 'reserva/:codigo',
    loadComponent: () => import('./reserva/acompanhar-reserva.page').then((m) => m.AcompanharReservaPage),
  },

  // ---------------------------------------------------------------- area da equipe
  {
    path: 'admin/login',
    loadComponent: () => import('./auth/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'admin',
    canActivate: [authGuard],
    component: AdminShellPage,
    children: [
      { path: '', redirectTo: 'painel', pathMatch: 'full' },
      // admin e funcionario
      { path: 'painel', loadComponent: () => import('./admin/painel/painel.page').then((m) => m.PainelPage) },
      { path: 'agenda', loadComponent: () => import('./admin/agenda/agenda.page').then((m) => m.AgendaPage) },
      { path: 'mensalistas', loadComponent: () => import('./admin/mensalistas/mensalistas.page').then((m) => m.MensalistasPage) },
      { path: 'conta', loadComponent: () => import('./admin/conta/conta.page').then((m) => m.ContaPage) },
      // so admin
      {
        path: 'quadras',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/quadras/quadras-admin.page').then((m) => m.QuadrasAdminPage),
      },
      {
        path: 'datas-especiais',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/datas-especiais/datas-especiais.page').then((m) => m.DatasEspeciaisPage),
      },
      {
        path: 'eventos',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/eventos/eventos.page').then((m) => m.EventosPage),
      },
      {
        path: 'manutencoes',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/manutencoes/manutencoes.page').then((m) => m.ManutencoesPage),
      },
      {
        path: 'financeiro',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/financeiro/financeiro.page').then((m) => m.FinanceiroPage),
      },
      {
        path: 'relatorios',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/relatorios/relatorios.page').then((m) => m.RelatoriosPage),
      },
      {
        path: 'equipe',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/equipe/equipe.page').then((m) => m.EquipePage),
      },
      {
        path: 'historico',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/historico/historico.page').then((m) => m.HistoricoPage),
      },
      {
        path: 'configuracoes',
        canActivate: [adminGuard],
        loadComponent: () => import('./admin/configuracoes/configuracoes.page').then((m) => m.ConfiguracoesPage),
      },
    ],
  },

  // Endereco antigo de login (de quando cliente tinha conta) leva ao login da equipe
  { path: 'login', redirectTo: 'admin/login' },
  { path: '**', redirectTo: '' }, // qualquer rota desconhecida volta para a home
];
