// Vitrine publica de quadras: qualquer visitante ve, sem precisar logar.
// Ao clicar em uma quadra, vai para o detalhe (preco + agenda de disponibilidade).
import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../core/services/quadra.service';
import { Quadra } from '../../core/models/quadra.model';
import { FotoEsporteComponent } from '../../shared/foto-esporte/foto-esporte.component';
import { moeda } from '../../shared/formatos';
import { nomeEsporte } from '../../shared/esporte-visual';

@Component({
  selector: 'app-quadras-lista',
  standalone: true,
  imports: [CommonModule, RouterLink, IonicModule, FotoEsporteComponent],
  templateUrl: './quadras-lista.page.html',
  styleUrl: './quadras-lista.page.scss',
})
export class QuadrasListaPage implements OnInit {
  quadras = signal<Quadra[]>([]);
  moeda = moeda;
  nomeEsporte = nomeEsporte;

  constructor(private quadraService: QuadraService) {}

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => {
      // Vitrine publica so mostra quadras ativas (inativa nao pode ser reservada mesmo)
      this.quadras.set(quadras.filter((q) => Boolean(q.ativa)));
    });
  }
}
