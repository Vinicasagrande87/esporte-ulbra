// Equipe e acessos (admin): cria logins de funcionarios (so reservas e mensalistas) ou de outros
// admins, redefine senha e desativa. Desativar corta o acesso na hora.
import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { EquipeService } from '../../core/services/gestao.service';
import { AuthService } from '../../core/services/auth.service';
import { Papel, UsuarioEquipe } from '../../core/models/gestao.model';
import { mensagemErro } from '../../shared/formatos';

@Component({
  selector: 'app-equipe',
  standalone: true,
  imports: [CommonModule, FormsModule, IonicModule],
  templateUrl: './equipe.page.html',
})
export class EquipePage {
  private equipeService = inject(EquipeService);
  usuarioLogado = inject(AuthService).usuario;

  usuarios = signal<UsuarioEquipe[]>([]);
  erro = signal<string | null>(null);
  mensagem = signal<string | null>(null);

  form = { nome: '', email: '', senha: '', role: 'funcionario' as Papel };
  redefinindo = signal<UsuarioEquipe | null>(null);
  novaSenha = '';

  ionViewWillEnter(): void {
    this.carregar();
  }

  carregar(): void {
    this.equipeService.listar().subscribe((u) => this.usuarios.set(u));
  }

  private feito(texto: string): void {
    this.mensagem.set(texto);
    this.erro.set(null);
    this.carregar();
  }

  criar(): void {
    this.mensagem.set(null);
    this.equipeService.criar(this.form).subscribe({
      next: (u) => {
        this.form = { nome: '', email: '', senha: '', role: 'funcionario' };
        this.feito(`Login criado para ${u.nome}. Passe o email e a senha para a pessoa.`);
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  alternarAtivo(u: UsuarioEquipe): void {
    this.equipeService.atualizar(u.id, { ativo: !u.ativo }).subscribe({
      next: () => this.feito(u.ativo ? `Acesso de ${u.nome} desativado.` : `Acesso de ${u.nome} reativado.`),
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }

  trocarPapel(u: UsuarioEquipe, role: Papel): void {
    this.equipeService.atualizar(u.id, { role }).subscribe({
      next: () => this.feito(`${u.nome} agora é ${role === 'admin' ? 'administrador' : 'funcionário'}.`),
      error: (erro) => {
        this.erro.set(mensagemErro(erro));
        this.carregar();
      },
    });
  }

  salvarSenha(): void {
    const u = this.redefinindo();
    if (!u) return;
    this.equipeService.atualizar(u.id, { senha: this.novaSenha }).subscribe({
      next: () => {
        this.redefinindo.set(null);
        this.novaSenha = '';
        this.feito(`Senha de ${u.nome} redefinida.`);
      },
      error: (erro) => this.erro.set(mensagemErro(erro)),
    });
  }
}
