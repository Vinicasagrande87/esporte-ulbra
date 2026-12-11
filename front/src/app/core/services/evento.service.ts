// Servico de acesso a API de eventos (restrito ao admin no backend)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Evento, NovoEvento } from '../models/evento.model';

@Injectable({ providedIn: 'root' })
export class EventoService {
  private readonly base = `${environment.apiUrl}/eventos`;

  constructor(private http: HttpClient) {}

  // GET /eventos - proximos eventos (incluirPassados = todos)
  listar(incluirPassados = false): Observable<Evento[]> {
    const params = incluirPassados ? new HttpParams().set('todos', '1') : new HttpParams();
    return this.http.get<Evento[]>(this.base, { params });
  }

  // POST /eventos - reserva quadras/estadio para um evento
  criar(dados: NovoEvento): Observable<Evento> {
    return this.http.post<Evento>(this.base, dados);
  }

  // DELETE /eventos/:id - remove o evento e libera os horarios
  remover(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
