// Mostra a foto real do esporte (tirada de /assets) quando existir; cai para o icone de bola
// desenhado (IconeBolaComponent) quando o tipo de esporte ainda nao tem foto cadastrada.
// O tamanho/formato (redondo, retangulo, banner) e controlado pelo elemento-pai via CSS.
import { Component, Input } from '@angular/core';
import { visualEsporte } from '../esporte-visual';
import { IconeBolaComponent } from '../icone-bola/icone-bola.component';

@Component({
  selector: 'app-foto-esporte',
  standalone: true,
  imports: [IconeBolaComponent],
  templateUrl: './foto-esporte.component.html',
  styleUrl: './foto-esporte.component.scss',
})
export class FotoEsporteComponent {
  @Input({ required: true }) tipo = ''; // ex: "volei", "futsal"... (quadra.tipo_esporte)

  get visual() {
    return visualEsporte(this.tipo);
  }
}
