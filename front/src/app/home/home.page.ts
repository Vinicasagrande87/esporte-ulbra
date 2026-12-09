// Tela inicial (landing page) do site: primeira coisa que qualquer visitante ve, antes do login.
// Nao exige autenticacao - apresenta os esportes com o preco por hora; clicar em um deles leva
// direto pra quadra correspondente, onde o visitante ve os horarios e reserva com nome e telefone.
// Visual: so verde-petroleo + dourado da identidade Ulbra; quem diferencia os esportes sao as fotos.
// As fontes (Space Grotesk e Inter) sao carregadas no index.html.
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { FotoEsporteComponent } from '../shared/foto-esporte/foto-esporte.component';
import { LogoUlbraComponent } from '../shared/logo-ulbra/logo-ulbra.component';
import { visualEsporte } from '../shared/esporte-visual';
import { QuadraService } from '../core/services/quadra.service';

// Um esporte exibido no trilho "Escolha o esporte": nome de exibicao + tipo (usado pelo FotoEsporteComponent)
interface EsporteHome {
  nome: string;
  tipo: string;
}

// Um item do bloco de estrutura (comodidades do complexo): so icone + titulo curto
interface ItemEstrutura {
  icone: string; // nome do ionicon (registrado em core/icons.ts)
  titulo: string;
}

// Um passo da secao "Como funciona"
interface PassoHome {
  titulo: string;
  descricao: string;
}

// O que guardamos da primeira quadra ativa de cada esporte: para onde linkar e quanto custa
interface QuadraDoEsporte {
  id: number;
  valorHora: number;
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [RouterLink, IonicModule, FotoEsporteComponent, LogoUlbraComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements OnInit {
  private quadraService = inject(QuadraService);

  // Esportes do complexo, na ordem em que aparecem no trilho
  esportes: EsporteHome[] = [
    { nome: 'Vôlei', tipo: 'volei' },
    { nome: 'Futsal', tipo: 'futsal' },
    { nome: 'Basquete', tipo: 'basquete' },
    { nome: 'Tênis', tipo: 'tenis' },
    { nome: 'Futevôlei', tipo: 'futevolei' },
    { nome: 'Beach Tênis', tipo: 'beach_tenis' },
  ];

  // Passo a passo da reserva: deixa claro que nao precisa de conta
  passos: PassoHome[] = [
    { titulo: 'Escolha a quadra', descricao: 'Vôlei, futsal, tênis e mais.' },
    { titulo: 'Escolha dia e horário', descricao: 'Veja os horários livres e o valor de cada um.' },
    { titulo: 'Informe nome e telefone', descricao: 'Sem cadastro e sem senha.' },
    { titulo: 'Pague o sinal e pronto', descricao: 'Pix + comprovante no WhatsApp. O complexo confirma.' },
  ];

  // Comodidades do complexo (reforcam o que nao aparece nas fotos das quadras)
  estrutura: ItemEstrutura[] = [
    { icone: 'shirt-outline', titulo: 'Vestiários' },
    { icone: 'water-outline', titulo: 'Banheiros' },
    { icone: 'car-outline', titulo: 'Estacionamento' },
  ];

  // Mapa tipo_esporte (normalizado) -> primeira quadra ativa daquele tipo (id + valor_hora)
  private quadraPorTipo = new Map<string, QuadraDoEsporte>();

  ngOnInit(): void {
    this.quadraService.listar().subscribe((quadras) => {
      for (const quadra of quadras) {
        if (!quadra.ativa) {
          continue; // quadra inativa nao pode ser reservada: nem linka nem mostra preco dela
        }
        const chave = visualEsporte(quadra.tipo_esporte).icone; // normaliza (ex: "Tênis" e "tenis" == mesma chave)
        if (!this.quadraPorTipo.has(chave)) {
          // guarda so a primeira quadra encontrada daquele tipo (o preco exibido e o dela)
          this.quadraPorTipo.set(chave, { id: quadra.id, valorHora: Number(quadra.valor_hora) });
        }
      }
    });
  }

  // Rota do cartao: se ja existe uma quadra ativa daquele esporte, vai direto pro detalhe dela;
  // senao (esporte ainda sem quadra cadastrada), cai na vitrine geral de quadras
  linkDoEsporte(tipo: string): string[] {
    const quadra = this.quadraPorTipo.get(visualEsporte(tipo).icone);
    return quadra ? ['/quadras', String(quadra.id)] : ['/quadras'];
  }

  // Preco do cartao no formato "R$ 80/h" (ou "R$ 82,50/h"); null esconde o preco quando o
  // esporte nao tem quadra ativa (ou a API ainda nao respondeu)
  precoDoEsporte(tipo: string): string | null {
    const quadra = this.quadraPorTipo.get(visualEsporte(tipo).icone);
    if (!quadra || Number.isNaN(quadra.valorHora)) {
      return null;
    }
    const valor = quadra.valorHora.toLocaleString('pt-BR', {
      minimumFractionDigits: Number.isInteger(quadra.valorHora) ? 0 : 2,
      maximumFractionDigits: 2,
    });
    return `R$ ${valor}/h`;
  }
}
