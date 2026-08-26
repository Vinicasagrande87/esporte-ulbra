// Aba "Agenda" do cliente: escolhe a quadra/dia e ve os horarios livres para reservar
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../../core/services/quadra.service';
import { Quadra } from '../../../core/models/quadra.model';
import { CalendarioDisponibilidadeComponent } from '../../../shared/calendario-disponibilidade/calendario-disponibilidade.component';

@Component({
  selector: 'app-cliente-agenda',
  standalone: true,
  imports: [CommonModule, IonicModule, CalendarioDisponibilidadeComponent],
  templateUrl: './agenda.page.html',
})
export class AgendaPage implements OnInit {
  quadras = signal<Quadra[]>([]); // lista de quadras ativas, para o calendario escolher

  constructor(private quadraService: QuadraService) {}

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => {
      // Cliente so pode escolher quadras ativas (inativa nao pode ser reservada, regra do backend)
      this.quadras.set(quadras.filter((q) => Boolean(q.ativa)));
    });
  }
}
