// Servico de acesso a API de quadras
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Quadra } from '../models/quadra.model';

@Injectable({ providedIn: 'root' }) // instancia unica compartilhada pela aplicacao
export class QuadraService {
  private readonly base = `${environment.apiUrl}/quadras`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // GET /quadras - lista todas as quadras (qualquer usuario logado pode ver)
  listar(): Observable<Quadra[]> {
    return this.http.get<Quadra[]>(this.base);
  }

  // GET /quadras/:id - detalhe de uma quadra
  buscar(id: number): Observable<Quadra> {
    return this.http.get<Quadra>(`${this.base}/${id}`);
  }

  // POST /quadras - cria uma quadra nova (somente admin, validado no backend)
  criar(dados: Partial<Quadra>): Observable<Quadra> {
    return this.http.post<Quadra>(this.base, dados);
  }

  // PUT /quadras/:id - atualiza dados de uma quadra (somente admin)
  atualizar(id: number, dados: Partial<Quadra>): Observable<Quadra> {
    return this.http.put<Quadra>(`${this.base}/${id}`, dados);
  }

  // DELETE /quadras/:id - desativa a quadra (soft-delete, somente admin)
  desativar(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
