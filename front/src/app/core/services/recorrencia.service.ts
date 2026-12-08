// Servico de acesso a API de reservas recorrentes (horario fixo semanal)
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NovaRecorrencia, Recorrencia } from '../models/recorrencia.model';
import { Reserva } from '../models/reserva.model';

// Formato da resposta ao criar uma recorrencia: traz a recorrencia e o resultado da geracao de ocorrencias
export interface RespostaCriacaoRecorrencia {
  recorrencia: Recorrencia;
  ocorrencias_criadas: Reserva[]; // datas que foram criadas com sucesso na agenda
  ocorrencias_puladas: { data: string; motivo: string }[]; // datas puladas por conflito/manutencao
}

@Injectable({ providedIn: 'root' })
export class RecorrenciaService {
  private readonly base = `${environment.apiUrl}/recorrencias`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // GET /recorrencias - admin ve todas, cliente ve so as proprias
  listar(): Observable<Recorrencia[]> {
    return this.http.get<Recorrencia[]>(this.base);
  }

  // POST /recorrencias - cria a recorrencia e ja gera as ocorrencias futuras na agenda
  criar(dados: NovaRecorrencia): Observable<RespostaCriacaoRecorrencia> {
    return this.http.post<RespostaCriacaoRecorrencia>(this.base, dados);
  }

  // PATCH /recorrencias/:id/confirmar - admin confirma todas as ocorrencias futuras pendentes da serie
  confirmar(id: number): Observable<{ recorrencia: Recorrencia; confirmadas: number }> {
    return this.http.patch<{ recorrencia: Recorrencia; confirmadas: number }>(`${this.base}/${id}/confirmar`, {});
  }

  // PATCH /recorrencias/:id/cancelar - encerra a serie inteira (nao afeta ocorrencias ja passadas)
  cancelar(id: number): Observable<Recorrencia> {
    return this.http.patch<Recorrencia>(`${this.base}/${id}/cancelar`, {});
  }
}
