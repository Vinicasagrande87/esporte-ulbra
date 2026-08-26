// Interceptor funcional: anexa o token JWT em toda requisicao feita para a nossa API
import { HttpInterceptorFn } from '@angular/common/http'; // tipo de interceptor funcional do Angular
import { inject } from '@angular/core'; // permite injetar servicos fora de um construtor
import { AuthService } from '../services/auth.service'; // servico que guarda o token atual
import { environment } from '../../../environments/environment'; // usado para so anexar o token nas chamadas da nossa API

// Funcao chamada pelo Angular para cada requisicao HTTP feita pela aplicacao
export const jwtInterceptor: HttpInterceptorFn = (requisicao, proximo) => {
  const authService = inject(AuthService); // pega a instancia do servico de autenticacao
  const token = authService.obterToken(); // busca o token salvo, se houver

  // So anexa o token quando a chamada e para a nossa propria API (evita vazar o token para terceiros)
  const ehChamadaDaApi = requisicao.url.startsWith(environment.apiUrl);

  if (token && ehChamadaDaApi) {
    // clone() cria uma copia da requisicao com o novo cabecalho, pois requisicoes HTTP sao imutaveis
    requisicao = requisicao.clone({
      setHeaders: { Authorization: `Bearer ${token}` }, // anexa o token no formato esperado pelo backend
    });
  }

  return proximo(requisicao); // segue o fluxo normal da requisicao (com ou sem o cabecalho)
};
