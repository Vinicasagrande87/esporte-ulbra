// Servico da configuracao do estabelecimento: % do sinal, chave Pix, WhatsApp e expiracao de pendentes
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Configuracao } from '../models/gestao.model';

@Injectable({ providedIn: 'root' })
export class ConfiguracaoService {
  private readonly base = `${environment.apiUrl}/configuracao`;
  private cache$?: Observable<Configuracao>;

  constructor(private http: HttpClient) {}

  // GET /configuracao - publica (o site mostra a chave Pix e o WhatsApp). Guardada em cache na sessao.
  obter(recarregar = false): Observable<Configuracao> {
    if (!this.cache$ || recarregar) {
      this.cache$ = this.http.get<Configuracao>(this.base).pipe(shareReplay(1));
    }
    return this.cache$;
  }

  // PUT /configuracao - so admin
  atualizar(dados: Configuracao): Observable<Configuracao> {
    this.cache$ = undefined;
    return this.http.put<Configuracao>(this.base, dados);
  }
}
