// Pagina /reserva/:codigo: o cliente avulso acompanha o pedido (aguardando, confirmada, cancelada),
// ve como pagar o sinal (chave Pix com botao copiar), manda o comprovante pelo WhatsApp com a mensagem
// pronta e pode desistir enquanto o pedido ainda esta aguardando. Esse link e o "comprovante" dele.
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonicModule } from '@ionic/angular';
import { ReservaService } from '../core/services/reserva.service';
import { ConfiguracaoService } from '../core/services/configuracao.service';
import { ReservaPublica } from '../core/models/reserva.model';
import { Configuracao } from '../core/models/gestao.model';
import { dataCurta, linkWhatsApp, mensagemErro, moeda } from '../shared/formatos';

@Component({
  selector: 'app-acompanhar-reserva',
  standalone: true,
  imports: [CommonModule, RouterLink, IonicModule],
  templateUrl: './acompanhar-reserva.page.html',
  styleUrl: './acompanhar-reserva.page.scss',
})
export class AcompanharReservaPage implements OnInit {
  private route = inject(ActivatedRoute);
  private reservaService = inject(ReservaService);
  private configuracaoService = inject(ConfiguracaoService);

  codigo = this.route.snapshot.paramMap.get('codigo') ?? '';
  acabouDePedir = this.route.snapshot.queryParamMap.has('nova');

  reserva = signal<ReservaPublica | null>(null);
  config = signal<Configuracao | null>(null);
  erro = signal<string | null>(null);
  copiado = signal(false);
  cancelando = signal(false);
  confirmarCancelamento = signal(false);

  moeda = moeda;
  dataCurta = dataCurta;
  linkPagina = window.location.href.split('?')[0];

  linkWhatsApp = computed(() => {
    const r = this.reserva();
    const c = this.config();
    if (!r || !c?.whatsapp) return null;
    const sinal = r.valor_sinal > 0 ? `\nSinal: ${moeda(r.valor_sinal)} (comprovante em anexo)` : '';
    const mensagem =
      `Olá! Fiz um pedido de reserva:\n` +
      `${r.nome_quadra} - ${dataCurta(r.data)}, ${r.hora_inicio} às ${r.hora_fim}\n` +
      `Nome: ${r.nome_cliente}\nValor: ${moeda(r.valor_cobrado)}${sinal}\n` +
      `Acompanhar: ${this.linkPagina}`;
    return linkWhatsApp(c.whatsapp, mensagem);
  });

  ngOnInit(): void {
    this.carregar();
    this.configuracaoService.obter().subscribe((config) => this.config.set(config));
  }

  carregar(): void {
    this.reservaService.buscarPublica(this.codigo).subscribe({
      next: (reserva) => this.reserva.set(reserva),
      error: (erro) => this.erro.set(mensagemErro(erro, 'Reserva não encontrada.')),
    });
  }

  async copiarPix(): Promise<void> {
    const chave = this.config()?.chave_pix;
    if (!chave) return;
    try {
      await navigator.clipboard.writeText(chave);
      this.copiado.set(true);
      setTimeout(() => this.copiado.set(false), 2500);
    } catch {
      // navegador sem permissao de copiar: a chave continua visivel para copiar a mao
    }
  }

  cancelar(): void {
    this.cancelando.set(true);
    this.reservaService.cancelarPublica(this.codigo).subscribe({
      next: (reserva) => {
        this.reserva.set(reserva);
        this.cancelando.set(false);
        this.confirmarCancelamento.set(false);
      },
      error: (erro) => {
        this.cancelando.set(false);
        this.erro.set(mensagemErro(erro));
      },
    });
  }
}
