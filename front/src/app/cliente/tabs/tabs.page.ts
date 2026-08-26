// Casca de navegacao do cliente: barra de abas fixa embaixo (Agenda / Minhas Reservas / Perfil)
import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';

@Component({
  selector: 'app-cliente-tabs',
  standalone: true,
  imports: [IonicModule],
  templateUrl: './tabs.page.html',
})
export class ClienteTabsPage {}
