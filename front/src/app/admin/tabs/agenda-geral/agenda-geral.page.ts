// Aba "Agenda Geral" do admin: mesmo calendario do cliente, mas em modo admin
// (ve reservas de qualquer cliente e pode cancelar qualquer uma)
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../../core/services/quadra.service';
import { Quadra } from '../../../core/models/quadra.model';
import { CalendarioDisponibilidadeComponent } from '../../../shared/calendario-disponibilidade/calendario-disponibilidade.component';

@Component({
  selector: 'app-agenda-geral',
  standalone: true,
  imports: [CommonModule, IonicModule, CalendarioDisponibilidadeComponent],
  templateUrl: './agenda-geral.page.html',
})
export class AgendaGeralPage implements OnInit {
  quadras = signal<Quadra[]>([]); // admin ve todas as quadras, inclusive inativas (agenda historica)

  constructor(private quadraService: QuadraService) {}

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => this.quadras.set(quadras));
  }
}
