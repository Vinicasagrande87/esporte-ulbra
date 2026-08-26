// Tela inicial (landing page) do site: primeira coisa que qualquer visitante ve, antes do login.
// Nao exige autenticacao - so apresenta os esportes; clicar em um deles leva direto pra quadra
// correspondente, onde o visitante ve a agenda (reservar de fato so pede login la, nao aqui).
import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FotoEsporteComponent } from '../shared/foto-esporte/foto-esporte.component';
import { LogoUlbraComponent } from '../shared/logo-ulbra/logo-ulbra.component';
import { visualEsporte } from '../shared/esporte-visual';
import { QuadraService } from '../core/services/quadra.service';

// Um esporte exibido no header dividido da home: nome de exibicao + tipo (usado pelo FotoEsporteComponent)
interface EsporteHome {
  nome: string;
  tipo: string;
}

// Um item da secao "Nossa Estrutura" (comodidades do complexo)
interface ItemEstrutura {
  icone: string; // nome do ionicon
  titulo: string;
  descricao: string;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, IonicModule, FotoEsporteComponent, LogoUlbraComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit {
  // Esportes do complexo, na ordem em que aparecem nas faixas do header (3 colunas x 2 linhas)
  esportes: EsporteHome[] = [
    { nome: 'Vôlei', tipo: 'volei' },
    { nome: 'Futsal', tipo: 'futsal' },
    { nome: 'Basquete', tipo: 'basquete' },
    { nome: 'Tênis', tipo: 'tenis' },
    { nome: 'Futevôlei', tipo: 'futevolei' },
    { nome: 'Beach Tênis', tipo: 'beach_tenis' },
  ];

  // Comodidades do complexo, exibidas na secao "Nossa Estrutura"
  estrutura: ItemEstrutura[] = [
    {
      icone: 'shirt-outline',
      titulo: 'Vestiários',
      descricao: 'Vestiários completos para trocar de roupa com conforto antes e depois do jogo.',
    },
    {
      icone: 'water-outline',
      titulo: 'Banheiros',
      descricao: 'Banheiros limpos e de fácil acesso em toda a área do complexo.',
    },
    {
      icone: 'car-outline',
      titulo: 'Estacionamento',
      descricao: 'Estacionamento amplo para você deixar o carro com tranquilidade.',
    },
  ];

  // Mapa tipo_esporte -> id da primeira quadra ativa daquele tipo, para o link de cada faixa
  private quadraIdPorTipo = new Map<string, number>();

  constructor(private quadraService: QuadraService) {}

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => {
      for (const quadra of quadras) {
        if (!quadra.ativa) {
          continue; // quadra inativa nao pode ser reservada, nao faz sentido linkar pra ela
        }
        const chave = visualEsporte(quadra.tipo_esporte).icone; // normaliza (ex: "Tênis" e "tenis" == mesma chave)
        if (!this.quadraIdPorTipo.has(chave)) {
          this.quadraIdPorTipo.set(chave, quadra.id); // guarda so a primeira quadra encontrada daquele tipo
        }
      }
    });
  }

  // Cor de fundo de cada faixa do header (aparece por baixo/atras enquanto a foto carrega)
  corDoEsporte(tipo: string): string {
    return visualEsporte(tipo).cor;
  }

  // Rota da faixa: se ja existe uma quadra ativa daquele esporte, vai direto pro detalhe dela;
  // senao (esporte ainda sem quadra cadastrada), cai na vitrine geral de quadras
  linkDoEsporte(tipo: string): string[] {
    const chave = visualEsporte(tipo).icone;
    const quadraId = this.quadraIdPorTipo.get(chave);
    return quadraId ? ['/quadras', String(quadraId)] : ['/quadras'];
  }
}
