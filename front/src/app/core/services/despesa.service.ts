// Servico de acesso a API de despesas operacionais (agua, luz, funcionarios, outro)
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Despesa, NovaDespesa } from '../models/despesa.model';

@Injectable({ providedIn: 'root' })
export class DespesaService {
  private readonly base = `${environment.apiUrl}/despesas`; // url base deste recurso

  constructor(private http: HttpClient) {}

  // Baixa o comprovante com o token do admin (o arquivo nao abre para quem so tiver o link)
  baixarComprovante(caminho: string): Observable<Blob> {
    return this.http.get(`${environment.apiUrl}${caminho}`, { responseType: 'blob' });
  }

  // GET /despesas - lista despesas, com filtro opcional de periodo
  listar(filtro: { data_inicio?: string; data_fim?: string } = {}): Observable<Despesa[]> {
    let params = new HttpParams();
    if (filtro.data_inicio) {
      params = params.set('data_inicio', filtro.data_inicio);
    }
    if (filtro.data_fim) {
      params = params.set('data_fim', filtro.data_fim);
    }
    return this.http.get<Despesa[]>(this.base, { params });
  }

  // POST /despesas - lanca uma nova despesa, com comprovante opcional (PDF/foto da conta)
  criar(dados: NovaDespesa): Observable<Despesa> {
    return this.http.post<Despesa>(this.base, this.paraFormData(dados));
  }

  // DELETE /despesas/:id - remove uma despesa lancada por engano
  remover(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }

  // Monta um FormData (multipart) para poder enviar o arquivo do comprovante junto dos campos
  private paraFormData(dados: NovaDespesa): FormData {
    const formData = new FormData();
    formData.append('categoria', dados.categoria);
    formData.append('valor', String(dados.valor));
    formData.append('data', dados.data);
    if (dados.descricao) {
      formData.append('descricao', dados.descricao);
    }
    if (dados.comprovante) {
      formData.append('comprovante', dados.comprovante);
    }
    return formData;
  }
}
