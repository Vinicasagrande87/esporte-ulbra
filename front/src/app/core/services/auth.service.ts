// Servico responsavel pelo login da equipe e por manter o usuario logado em memoria/localStorage
import { Injectable, signal, computed } from '@angular/core'; // signal = estado reativo do Angular
import { HttpClient } from '@angular/common/http'; // cliente HTTP para chamar a API
import { Observable, tap } from 'rxjs'; // tap executa um efeito colateral sem alterar o valor emitido
import { environment } from '../../../environments/environment'; // endereco base da API
import { RespostaAutenticacao, Usuario } from '../models/usuario.model'; // tipos de dados

const CHAVE_TOKEN = 'esporte.token'; // chave usada no localStorage para o token
const CHAVE_USUARIO = 'esporte.usuario'; // chave usada no localStorage para os dados do usuario

@Injectable({ providedIn: 'root' }) // servico unico compartilhado por toda a aplicacao
export class AuthService {
  // Signal privado com o usuario atualmente logado (ou null se ninguem estiver logado)
  private usuarioSignal = signal<Usuario | null>(this.carregarUsuarioSalvo());

  // Exposicao somente leitura do usuario logado, para os componentes reagirem a mudancas
  usuario = this.usuarioSignal.asReadonly();

  // Computed que diz se o usuario logado e admin (usado pelos guards e pelo menu)
  ehAdmin = computed(() => this.usuarioSignal()?.role === 'admin');

  // Funcionario: so reservas e mensalistas
  ehFuncionario = computed(() => this.usuarioSignal()?.role === 'funcionario');

  constructor(private http: HttpClient) {} // injeta o HttpClient do Angular

  // Le o usuario salvo no localStorage na inicializacao da aplicacao (mantem login entre recarregamentos)
  // (sessoes antigas de cliente, de quando o cliente tinha conta, sao descartadas)
  private carregarUsuarioSalvo(): Usuario | null {
    const bruto = localStorage.getItem(CHAVE_USUARIO); // busca o JSON salvo, se existir
    const usuario: Usuario | null = bruto ? JSON.parse(bruto) : null;
    if (usuario && !['admin', 'funcionario'].includes(usuario.role)) {
      localStorage.removeItem(CHAVE_USUARIO);
      localStorage.removeItem(CHAVE_TOKEN);
      return null;
    }
    return usuario;
  }

  // POST /auth/login - autentica o usuario e guarda token + dados em memoria e localStorage
  login(email: string, senha: string): Observable<RespostaAutenticacao> {
    return this.http
      .post<RespostaAutenticacao>(`${environment.apiUrl}/auth/login`, { email, senha }) // chama a API
      .pipe(tap((resposta) => this.persistirSessao(resposta))); // ao dar certo, salva a sessao
  }

  // PATCH /auth/senha - o proprio usuario troca a senha
  trocarSenha(senhaAtual: string, novaSenha: string): Observable<{ ok: boolean }> {
    return this.http.patch<{ ok: boolean }>(`${environment.apiUrl}/auth/senha`, { senha_atual: senhaAtual, nova_senha: novaSenha });
  }

  // Guarda o token e o usuario tanto no signal (para a UI reagir) quanto no localStorage (para persistir)
  private persistirSessao(resposta: RespostaAutenticacao): void {
    localStorage.setItem(CHAVE_TOKEN, resposta.token); // salva o token para o interceptor usar depois
    localStorage.setItem(CHAVE_USUARIO, JSON.stringify(resposta.usuario)); // salva os dados do usuario
    this.usuarioSignal.set(resposta.usuario); // atualiza o estado reativo
  }

  // Devolve o token salvo (usado pelo interceptor para montar o cabecalho Authorization)
  obterToken(): string | null {
    return localStorage.getItem(CHAVE_TOKEN);
  }

  // Encerra a sessao: limpa memoria e localStorage
  logout(): void {
    localStorage.removeItem(CHAVE_TOKEN); // remove o token salvo
    localStorage.removeItem(CHAVE_USUARIO); // remove os dados do usuario salvos
    this.usuarioSignal.set(null); // limpa o estado reativo
  }

  // Diz se existe uma sessao ativa (usado pelo guard de autenticacao).
  // Token vencido conta como deslogado: limpa a sessao em vez de esperar a API responder 401.
  estaLogado(): boolean {
    const token = this.obterToken();
    if (!token) {
      return false;
    }
    if (this.tokenExpirado(token)) {
      this.logout();
      return false;
    }
    return true;
  }

  // Le o campo "exp" (segundos desde 1970) do payload do JWT, sem validar assinatura (isso e papel da API)
  private tokenExpirado(token: string): boolean {
    try {
      const payloadBase64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(payloadBase64));
      return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
    } catch {
      return true; // token ilegivel: trata como invalido
    }
  }
}
