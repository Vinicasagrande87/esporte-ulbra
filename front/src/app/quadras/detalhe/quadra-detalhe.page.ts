// Detalhe publico de uma quadra: mostra preco, descricao e a agenda de disponibilidade,
// sem exigir login. Reservar tambem nao exige login: quem nao esta logado informa os dados
// de contato num formulario (o calendario compartilhado cuida disso).
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../core/services/quadra.service';
import { Quadra } from '../../core/models/quadra.model';
import { FotoEsporteComponent } from '../../shared/foto-esporte/foto-esporte.component';
import { CalendarioDisponibilidadeComponent } from '../../shared/calendario-disponibilidade/calendario-disponibilidade.component';

@Component({
  selector: 'app-quadra-detalhe',
  standalone: true,
  imports: [CommonModule, IonicModule, FotoEsporteComponent, CalendarioDisponibilidadeComponent],
  templateUrl: './quadra-detalhe.page.html',
  styleUrl: './quadra-detalhe.page.scss',
})
export class QuadraDetalhePage implements OnInit {
  quadra = signal<Quadra | null>(null);

  constructor(private route: ActivatedRoute, private quadraService: QuadraService) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id')); // id da quadra vindo da URL /quadras/:id
    this.quadraService.buscar(id).subscribe((quadra) => this.quadra.set(quadra));
  }
}
