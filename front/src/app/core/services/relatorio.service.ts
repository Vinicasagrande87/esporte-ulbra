// Servico de acesso aos relatorios (acesso restrito ao admin, controlado pelo backend)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RelatorioPorCategoria, RelatorioPorQuadra, ResumoFinanceiro } from '../models/relatorio.model';

// Periodo opcional aceito por todos os relatorios
export interface FiltroPeriodo {
  data_inicio?: string; // formato YYYY-MM-DD
  data_fim?: string; // formato YYYY-MM-DD
}

@Injectable({ providedIn: 'root' })
export class RelatorioService {
  private readonly base = `${environment.apiUrl}/relatorios`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // Monta os query params comuns aos tres relatorios, a partir do filtro de periodo
  private montarParams(filtro: FiltroPeriodo): HttpParams {
    let params = new HttpParams();
    if (filtro.data_inicio) {
      params = params.set('data_inicio', filtro.data_inicio);
    }
    if (filtro.data_fim) {
      params = params.set('data_fim', filtro.data_fim);
    }
    return params;
  }

  // GET /relatorios/faturamento - total faturado por quadra no periodo
  faturamento(filtro: FiltroPeriodo = {}): Observable<RelatorioPorQuadra[]> {
    return this.http.get<RelatorioPorQuadra[]>(`${this.base}/faturamento`, { params: this.montarParams(filtro) });
  }

  // GET /relatorios/ocupacao - total de reservas por quadra no periodo
  ocupacao(filtro: FiltroPeriodo = {}): Observable<RelatorioPorQuadra[]> {
    return this.http.get<RelatorioPorQuadra[]>(`${this.base}/ocupacao`, { params: this.montarParams(filtro) });
  }

  // GET /relatorios/manutencoes - total gasto com manutencao por quadra no periodo
  gastoManutencao(filtro: FiltroPeriodo = {}): Observable<RelatorioPorQuadra[]> {
    return this.http.get<RelatorioPorQuadra[]>(`${this.base}/manutencoes`, { params: this.montarParams(filtro) });
  }

  // GET /relatorios/gastos-operacionais - total de despesas por categoria (agua, luz, funcionarios...) no periodo
  gastoOperacional(filtro: FiltroPeriodo = {}): Observable<RelatorioPorCategoria[]> {
    return this.http.get<RelatorioPorCategoria[]>(`${this.base}/gastos-operacionais`, { params: this.montarParams(filtro) });
  }

  // GET /relatorios/resumo-financeiro - faturamento x gastos x lucro do periodo (visao geral do negocio)
  resumoFinanceiro(filtro: FiltroPeriodo = {}): Observable<ResumoFinanceiro> {
    return this.http.get<ResumoFinanceiro>(`${this.base}/resumo-financeiro`, { params: this.montarParams(filtro) });
  }
}
