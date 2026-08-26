// Servico de acesso a API de manutencoes (acesso restrito ao admin, controlado pelo backend)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Manutencao, NovaManutencao } from '../models/manutencao.model';
import { Reserva } from '../models/reserva.model';

// Formato da resposta ao criar uma manutencao: traz a manutencao e as reservas que ficaram afetadas
export interface RespostaCriacaoManutencao {
  manutencao: Manutencao;
  reservas_afetadas: Reserva[]; // reservas ja existentes que caem dentro do periodo bloqueado
}

@Injectable({ providedIn: 'root' })
export class ManutencaoService {
  private readonly base = `${environment.apiUrl}/manutencoes`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // GET /manutencoes - lista manutencoes, com filtro opcional por quadra
  listar(quadraId?: number): Observable<Manutencao[]> {
    let params = new HttpParams();
    if (quadraId) {
      params = params.set('quadra_id', quadraId); // filtra por quadra, se informado
    }
    return this.http.get<Manutencao[]>(this.base, { params });
  }

  // POST /manutencoes - agenda uma nova manutencao
  criar(dados: NovaManutencao): Observable<RespostaCriacaoManutencao> {
    return this.http.post<RespostaCriacaoManutencao>(this.base, dados);
  }

  // PUT /manutencoes/:id - atualiza uma manutencao (ex: lancar o valor gasto ao concluir)
  atualizar(id: number, dados: Partial<Manutencao>): Observable<Manutencao> {
    return this.http.put<Manutencao>(`${this.base}/${id}`, dados);
  }

  // DELETE /manutencoes/:id - remove uma manutencao cadastrada por engano
  remover(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
