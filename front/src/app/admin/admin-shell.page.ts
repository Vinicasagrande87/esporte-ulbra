// Casca da area da equipe: menu lateral fixo no desktop (vira menu "hamburguer" no celular) com as
// telas que cada papel pode usar. Funcionario ve so o que e de reservas.
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { filter, Subscription } from 'rxjs';
import { AuthService } from '../core/services/auth.service';
import { ReservaService } from '../core/services/reserva.service';
import { LogoUlbraComponent } from '../shared/logo-ulbra/logo-ulbra.component';

interface ItemMenu {
  titulo: string;
  icone: string;
  link: string;
  soAdmin: boolean;
  grupo: 'Reservas' | 'Gestão' | 'Conta';
}

const ITENS: ItemMenu[] = [
  { titulo: 'Painel', icone: 'home-outline', link: '/admin/painel', soAdmin: false, grupo: 'Reservas' },
  { titulo: 'Agenda', icone: 'calendar-outline', link: '/admin/agenda', soAdmin: false, grupo: 'Reservas' },
  { titulo: 'Mensalistas', icone: 'people-outline', link: '/admin/mensalistas', soAdmin: false, grupo: 'Reservas' },
  { titulo: 'Quadras, preços e horários', icone: 'basketball-outline', link: '/admin/quadras', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Feriados e datas especiais', icone: 'today-outline', link: '/admin/datas-especiais', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Eventos', icone: 'flag-outline', link: '/admin/eventos', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Manutenções', icone: 'construct-outline', link: '/admin/manutencoes', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Despesas e profissionais', icone: 'wallet-outline', link: '/admin/financeiro', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Relatórios (PDF)', icone: 'document-text-outline', link: '/admin/relatorios', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Equipe e acessos', icone: 'key-outline', link: '/admin/equipe', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Histórico de alterações', icone: 'time-outline', link: '/admin/historico', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Configurações', icone: 'settings-outline', link: '/admin/configuracoes', soAdmin: true, grupo: 'Gestão' },
  { titulo: 'Minha conta', icone: 'person-outline', link: '/admin/conta', soAdmin: false, grupo: 'Conta' },
];

@Component({
  selector: 'app-admin-shell',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, IonicModule, LogoUlbraComponent],
  templateUrl: './admin-shell.page.html',
  styleUrl: './admin-shell.page.scss',
})
export class AdminShellPage implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private reservaService = inject(ReservaService);
  private router = inject(Router);
  private navegacao?: Subscription;
  private intervalo?: ReturnType<typeof setInterval>;

  usuario = this.authService.usuario;
  novasReservas = signal(0); // pedidos do site que a equipe ainda nao viu

  grupos = computed(() => {
    const ehAdmin = this.authService.ehAdmin();
    const visiveis = ITENS.filter((item) => ehAdmin || !item.soAdmin);
    return (['Reservas', 'Gestão', 'Conta'] as const)
      .map((grupo) => ({ grupo, itens: visiveis.filter((i) => i.grupo === grupo) }))
      .filter((g) => g.itens.length);
  });

  ngOnInit(): void {
    this.atualizarAviso();
    this.intervalo = setInterval(() => this.atualizarAviso(), 60_000); // confere pedidos novos a cada minuto
    this.navegacao = this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.atualizarAviso());
  }

  ngOnDestroy(): void {
    this.navegacao?.unsubscribe();
    clearInterval(this.intervalo);
  }

  atualizarAviso(): void {
    if (!this.authService.estaLogado()) return;
    this.reservaService.contarNaoVisualizadas().subscribe({
      next: ({ total }) => this.novasReservas.set(total),
      error: () => undefined,
    });
  }

  sair(): void {
    this.authService.logout();
    this.router.navigateByUrl('/admin/login');
  }
}
