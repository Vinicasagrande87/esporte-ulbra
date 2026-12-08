// Servico da configuracao do estabelecimento: % do sinal antecipado e chave Pix para pagar o sinal
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Configuracao {
  percentual_sinal: number; // % do valor da reserva pago antecipadamente (0 = sem sinal)
  chave_pix: string | null; // chave Pix mostrada ao cliente para pagar o sinal
}

@Injectable({ providedIn: 'root' })
export class ConfiguracaoService {
  private readonly base = `${environment.apiUrl}/configuracao`;

  constructor(private http: HttpClient) {}

  // GET /configuracao - qualquer usuario logado
  obter(): Observable<Configuracao> {
    return this.http.get<Configuracao>(this.base);
  }

  // PUT /configuracao - so admin
  atualizar(dados: Configuracao): Observable<Configuracao> {
    return this.http.put<Configuracao>(this.base, dados);
  }
}
