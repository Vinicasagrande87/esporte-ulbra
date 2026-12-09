// Servico de acesso a API de reservas: rotas publicas (site) e da equipe
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  AgendaDia,
  Disponibilidade,
  NovaReservaEquipe,
  NovaReservaPublica,
  Reserva,
  ReservaPublica,
  ResultadoLote,
} from '../models/reserva.model';

// Filtros aceitos por GET /reservas
export interface FiltroReservas {
  data?: string;
  data_inicio?: string;
  data_fim?: string;
  status?: string;
  quadra_id?: number;
  mensalista_id?: number;
}

@Injectable({ providedIn: 'root' })
export class ReservaService {
  private readonly base = `${environment.apiUrl}/reservas`;

  constructor(private http: HttpClient) {}

  // ---------------------------------------------------------------- site (sem login)

  // Grade de horarios de 1h do dia, com valor e se esta livre
  disponibilidade(quadraId: number, data: string): Observable<Disponibilidade> {
    const params = new HttpParams().set('quadra_id', quadraId).set('data', data);
    return this.http.get<Disponibilidade>(`${this.base}/disponibilidade`, { params });
  }

  criarPublica(dados: NovaReservaPublica): Observable<ReservaPublica> {
    return this.http.post<ReservaPublica>(`${this.base}/publica`, dados);
  }

  buscarPublica(codigo: string): Observable<ReservaPublica> {
    return this.http.get<ReservaPublica>(`${this.base}/publica/${codigo}`);
  }

  cancelarPublica(codigo: string): Observable<ReservaPublica> {
    return this.http.patch<ReservaPublica>(`${this.base}/publica/${codigo}/cancelar`, {});
  }

  // ---------------------------------------------------------------- equipe

  listar(filtros: FiltroReservas = {}): Observable<Reserva[]> {
    let params = new HttpParams();
    for (const [chave, valor] of Object.entries(filtros)) {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(chave, String(valor));
      }
    }
    return this.http.get<Reserva[]>(this.base, { params });
  }

  // Agenda em grade do dia (todas as quadras)
  agenda(data: string): Observable<AgendaDia> {
    return this.http.get<AgendaDia>(`${this.base}/agenda`, { params: new HttpParams().set('data', data) });
  }

  criar(dados: NovaReservaEquipe): Observable<Reserva> {
    return this.http.post<Reserva>(this.base, dados);
  }

  // Varias datas de uma vez para um mensalista
  criarLote(dados: {
    mensalista_id: number;
    quadra_id: number;
    hora_inicio: string;
    hora_fim: string;
    datas: string[];
    valor_cobrado?: number | null;
  }): Observable<ResultadoLote> {
    return this.http.post<ResultadoLote>(`${this.base}/lote`, dados);
  }

  atualizar(id: number, dados: Partial<Pick<Reserva, 'quadra_id' | 'data' | 'hora_inicio' | 'hora_fim' | 'valor_cobrado' | 'observacao'>>): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}`, dados);
  }

  confirmar(id: number): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/confirmar`, {});
  }

  cancelar(id: number, motivo?: string): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/cancelar`, { motivo });
  }

  atualizarPagamento(id: number, statusPagamento: 'pendente' | 'pago', formaPagamento?: string): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/pagamento`, {
      status_pagamento: statusPagamento,
      forma_pagamento: formaPagamento,
    });
  }

  // Sino de reservas novas vindas do site
  contarNaoVisualizadas(): Observable<{ total: number }> {
    return this.http.get<{ total: number }>(`${this.base}/nao-visualizadas/contagem`);
  }

  marcarVisualizadas(): Observable<{ ok: boolean }> {
    return this.http.patch<{ ok: boolean }>(`${this.base}/marcar-visualizadas`, {});
  }
}
