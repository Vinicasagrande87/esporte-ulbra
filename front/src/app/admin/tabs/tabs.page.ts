// Casca de navegacao do admin: barra de abas fixa embaixo com as 5 secoes administrativas
import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular';

@Component({
  selector: 'app-admin-tabs',
  standalone: true,
  imports: [IonicModule],
  templateUrl: './tabs.page.html',
})
export class AdminTabsPage {}
