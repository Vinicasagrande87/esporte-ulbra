// Mapeia o "tipo_esporte" (texto livre cadastrado pelo admin, ex: "futsal") para uma cor, um
// icone de bola (usado como fallback) e uma foto real (usada sempre que existir).
export interface VisualEsporte {
  cor: string;
  icone: 'volei' | 'futsal' | 'basquete' | 'tenis' | 'futvolei' | 'beach_tenis' | 'generico';
  foto: string | null; // caminho em /assets, ou null se ainda nao tivermos uma foto para o esporte
}

// Paleta fixa dos esportes que o complexo oferece hoje
const MAPA_VISUAL: Record<string, VisualEsporte> = {
  volei: { cor: '#3880ff', icone: 'volei', foto: '/assets/volei.png' },
  futsal: { cor: '#2dd36f', icone: 'futsal', foto: '/assets/futsal.png' },
  basquete: { cor: '#ff6b35', icone: 'basquete', foto: '/assets/basquete.png' },
  tenis: { cor: '#c7ea46', icone: 'tenis', foto: '/assets/tenis.png' },
  futevolei: { cor: '#ffc409', icone: 'futvolei', foto: '/assets/futvolei.png' },
  futvolei: { cor: '#ffc409', icone: 'futvolei', foto: '/assets/futvolei.png' },
  beach_tenis: { cor: '#e08e45', icone: 'beach_tenis', foto: '/assets/beach-tenis.png' },
  beachtenis: { cor: '#e08e45', icone: 'beach_tenis', foto: '/assets/beach-tenis.png' },
};

// Cor/icone neutros para um tipo_esporte que o admin cadastrar e que ainda nao esta no mapa acima
const VISUAL_PADRAO: VisualEsporte = { cor: '#92949c', icone: 'generico', foto: null };

// Normaliza o texto (minusculo, sem acento) e devolve a cor/icone/foto correspondente
// Nome bonito do esporte para mostrar ao cliente (o cadastro pode estar sem acento, ex: "volei")
const NOMES: Record<string, string> = {
  volei: 'Vôlei',
  futsal: 'Futsal',
  basquete: 'Basquete',
  tenis: 'Tênis',
  futevolei: 'Futevôlei',
  futvolei: 'Futevôlei',
  beach_tenis: 'Beach Tênis',
  beachtenis: 'Beach Tênis',
};

function chaveEsporte(tipoEsporte: string): string {
  return (tipoEsporte || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/s+/g, '_');
}

export function nomeEsporte(tipoEsporte: string): string {
  return NOMES[chaveEsporte(tipoEsporte)] || tipoEsporte;
}

export function visualEsporte(tipoEsporte: string): VisualEsporte {
  const chave = (tipoEsporte || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // remove acentos (ex: "tênis" -> "tenis")
    .replace(/\s+/g, '_'); // "beach tenis" -> "beach_tenis"

  return MAPA_VISUAL[chave] || VISUAL_PADRAO;
}
