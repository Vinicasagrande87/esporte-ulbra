// Componente raiz da aplicacao: so serve de casca para o ion-app + router-outlet
import { Component } from '@angular/core';
import { IonicModule } from '@ionic/angular'; // fornece o ion-router-outlet e os demais componentes ion-*

@Component({
  selector: 'app-root', // tag usada no index.html para montar a aplicacao
  standalone: true, // componente standalone, sem NgModule
  imports: [IonicModule], // dependencias usadas no template deste componente
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {}
