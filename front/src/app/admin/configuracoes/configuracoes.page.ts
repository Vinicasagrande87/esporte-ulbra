// Configuracoes (admin): % do sinal, chave Pix, WhatsApp do complexo e prazo para o pedido pendente expirar
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { ConfiguracaoService } from '../../core/services/configuracao.service';
import { Configuracao } from '../../core/models/gestao.model';
import { mensagemErro, telefoneBR } from '../../shared/formatos';

@Component({
  selector: 'app-configuracoes',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './configuracoes.page.html',
})
export class ConfiguracoesPage {
  private configuracaoService = inject(ConfiguracaoService);

  config: Configuracao = { percentual_sinal: 0, chave_pix: '', whatsapp: '', horas_expiracao_pendente: 24 };
  mensagem = signal<string | null>(null);
  erro = signal<string | null>(null);

  ionViewWillEnter(): void {
    this.configuracaoService.obter(true).subscribe((c) => (this.config = { ...c, whatsapp: telefoneBR(c.whatsapp) }));
  }

  salvar(): void {
    this.mensagem.set(null);
    this.erro.set(null);
    this.configuracaoService
      .atualizar({ ...this.config, percentual_sinal: Number(this.config.percentual_sinal), horas_expiracao_pendente: Number(this.config.horas_expiracao_pendente) })
      .subscribe({
        next: (c) => {
          this.config = { ...c, whatsapp: telefoneBR(c.whatsapp) };
          this.mensagem.set('Configurações salvas.');
        },
        error: (erro) => this.erro.set(mensagemErro(erro)),
      });
  }
}
