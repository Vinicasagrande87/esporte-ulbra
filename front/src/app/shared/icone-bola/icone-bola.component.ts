// Desenha a "bolinha" ilustrativa de um esporte (SVG simples, sem depender de fotos reais).
// Reaproveitado na home, na vitrine de quadras e no detalhe da quadra.
import { Component, Input } from '@angular/core';
import { visualEsporte } from '../esporte-visual';

@Component({
  selector: 'app-icone-bola',
  standalone: true,
  templateUrl: './icone-bola.component.html',
  styleUrl: './icone-bola.component.scss',
})
export class IconeBolaComponent {
  @Input({ required: true }) tipo = ''; // ex: "volei", "futsal"... (quadra.tipo_esporte)

  // 'solido' = bola colorida (uso em cards com fundo branco); 'contraste' = bola translucida
  // (uso quando o proprio fundo ja esta na cor do esporte, ex: header da home)
  @Input() variante: 'solido' | 'contraste' = 'solido';

  // Cor e qual desenho de bola usar, calculados a partir do tipo de esporte
  get visual() {
    return visualEsporte(this.tipo);
  }

  // Cor de preenchimento do circulo principal, conforme a variante escolhida
  get corCirculo(): string {
    return this.variante === 'contraste' ? 'rgba(255,255,255,0.15)' : this.visual.cor;
  }
}
