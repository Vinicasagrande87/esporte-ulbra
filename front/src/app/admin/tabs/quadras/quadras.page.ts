// Aba "Quadras" do admin: lista, cria, edita e desativa quadras (o preco por hora fica neste formulario)
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { QuadraService } from '../../../core/services/quadra.service';
import { Quadra } from '../../../core/models/quadra.model';

@Component({
  selector: 'app-quadras',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, IonicModule],
  templateUrl: './quadras.page.html',
})
export class QuadrasPage implements OnInit {
  quadras = signal<Quadra[]>([]); // todas as quadras cadastradas (ativas e inativas)
  quadraEmEdicao = signal<Quadra | null>(null); // quadra sendo editada no momento, null = criando uma nova

  private fb = inject(NonNullableFormBuilder); // fabrica de formularios cujos controles nunca sao null
  private quadraService = inject(QuadraService);

  // Formulario unico reaproveitado tanto para criar quanto para editar uma quadra
  formulario = this.fb.group({
    nome: ['', [Validators.required]],
    tipo_esporte: ['', [Validators.required]],
    valor_hora: [0, [Validators.required, Validators.min(0.01)]],
    descricao: [''],
  });

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.quadraService.listar().subscribe((quadras) => this.quadras.set(quadras));
  }

  // Preenche o formulario com os dados da quadra clicada, entrando em modo de edicao
  editar(quadra: Quadra): void {
    this.quadraEmEdicao.set(quadra);
    this.formulario.patchValue({
      nome: quadra.nome,
      tipo_esporte: quadra.tipo_esporte,
      valor_hora: quadra.valor_hora,
      descricao: quadra.descricao || '',
    });
  }

  // Limpa o formulario e sai do modo de edicao (volta a criar uma quadra nova)
  cancelarEdicao(): void {
    this.quadraEmEdicao.set(null);
    this.formulario.reset({ nome: '', tipo_esporte: '', valor_hora: 0, descricao: '' });
  }

  // Submete o formulario: cria uma quadra nova ou atualiza a que esta em edicao
  salvar(): void {
    if (this.formulario.invalid) {
      this.formulario.markAllAsTouched();
      return;
    }

    const dados = this.formulario.getRawValue();
    const emEdicao = this.quadraEmEdicao();

    const operacao = emEdicao ? this.quadraService.atualizar(emEdicao.id, dados) : this.quadraService.criar(dados);

    operacao.subscribe(() => {
      this.cancelarEdicao(); // limpa o formulario apos salvar com sucesso
      this.carregar(); // atualiza a lista com o dado novo/editado
    });
  }

  // Desativa a quadra (soft-delete: preserva o historico de reservas antigas)
  desativar(quadra: Quadra): void {
    this.quadraService.desativar(quadra.id).subscribe(() => this.carregar());
  }

  // Reativa uma quadra que estava desativada
  reativar(quadra: Quadra): void {
    this.quadraService.atualizar(quadra.id, { ativa: true }).subscribe(() => this.carregar());
  }
}
