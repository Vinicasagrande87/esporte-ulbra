// Servico de acesso a API de reservas (a agenda)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Disponibilidade, NovaReserva, Reserva } from '../models/reserva.model';

@Injectable({ providedIn: 'root' })
export class ReservaService {
  private readonly base = `${environment.apiUrl}/reservas`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // GET /reservas - admin ve todas (filtros opcionais), cliente ve so as proprias (o backend decide isso)
  listar(filtros: { quadra_id?: number; data?: string; status?: string } = {}): Observable<Reserva[]> {
    let params = new HttpParams(); // monta a query string de forma segura
    if (filtros.quadra_id) {
      params = params.set('quadra_id', filtros.quadra_id); // filtra por quadra, se informado
    }
    if (filtros.data) {
      params = params.set('data', filtros.data); // filtra por data, se informado
    }
    if (filtros.status) {
      params = params.set('status', filtros.status); // ex: "pendente" = fila de confirmacao do admin
    }
    return this.http.get<Reserva[]>(this.base, { params });
  }

  // GET /reservas/disponibilidade - horarios ja ocupados de uma quadra em um dia especifico
  disponibilidade(quadraId: number, data: string): Observable<Disponibilidade> {
    const params = new HttpParams().set('quadra_id', quadraId).set('data', data);
    return this.http.get<Disponibilidade>(`${this.base}/disponibilidade`, { params });
  }

  // POST /reservas - cria uma reserva avulsa
  criar(dados: NovaReserva): Observable<Reserva> {
    return this.http.post<Reserva>(this.base, dados);
  }

  // PATCH /reservas/:id/confirmar - admin confirma uma reserva pendente (ex: apos receber o sinal)
  confirmar(id: number): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/confirmar`, {});
  }

  // PATCH /reservas/:id/cancelar - cancela uma reserva (dono ou admin, validado no backend)
  cancelar(id: number): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/cancelar`, {});
  }

  // PATCH /reservas/:id/pagamento - admin marca uma reserva como paga/pendente
  atualizarPagamento(id: number, statusPagamento: 'pendente' | 'pago', formaPagamento?: string): Observable<Reserva> {
    return this.http.patch<Reserva>(`${this.base}/${id}/pagamento`, {
      status_pagamento: statusPagamento,
      forma_pagamento: formaPagamento,
    });
  }
}
