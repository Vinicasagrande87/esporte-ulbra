// Registra em memoria os icones (ionicons) usados pelo app.
// Sem isso, <ion-icon name="..."> tenta buscar o SVG via rede/caminho de assets e fica em branco -
// addIcons() embute o SVG de cada icone direto no bundle, sem depender de fetch nenhum.
import { addIcons } from 'ionicons';
import {
  calendarOutline,
  listOutline,
  personOutline,
  basketballOutline,
  constructOutline,
  barChartOutline,
  shirtOutline,
  waterOutline,
  carOutline,
} from 'ionicons/icons';

export function registrarIcones(): void {
  addIcons({
    'calendar-outline': calendarOutline,
    'list-outline': listOutline,
    'person-outline': personOutline,
    'basketball-outline': basketballOutline,
    'construct-outline': constructOutline,
    'bar-chart-outline': barChartOutline,
    'shirt-outline': shirtOutline,
    'water-outline': waterOutline,
    'car-outline': carOutline,
  });
}
