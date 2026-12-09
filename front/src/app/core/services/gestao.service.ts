// Servicos das telas de gestao da equipe: painel, mensalistas, horarios, precos, equipe,
// historico, profissionais (folha) e relatorios
import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DiaHorario,
  ExcecaoHorario,
  FaixaPreco,
  HorarioSemanal,
  Mensalista,
  Painel,
  Papel,
  Profissional,
  RegistroHistorico,
  UsuarioEquipe,
} from '../models/gestao.model';
import { RelatoriosCompletos, TipoRelatorio } from '../models/relatorio.model';

const API = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class PainelService {
  constructor(private http: HttpClient) {}

  obter(): Observable<Painel> {
    return this.http.get<Painel>(`${API}/painel`);
  }
}

@Injectable({ providedIn: 'root' })
export class MensalistaService {
  constructor(private http: HttpClient) {}

  // mes = "YYYY-MM" traz o resumo do mes (reservas, total, pago, a receber)
  listar(mes?: string): Observable<Mensalista[]> {
    const params = mes ? new HttpParams().set('mes', mes) : undefined;
    return this.http.get<Mensalista[]>(`${API}/mensalistas`, { params });
  }

  criar(dados: { nome: string; telefone: string; observacao?: string }): Observable<Mensalista> {
    return this.http.post<Mensalista>(`${API}/mensalistas`, dados);
  }

  atualizar(id: number, dados: Partial<Mensalista>): Observable<Mensalista> {
    return this.http.put<Mensalista>(`${API}/mensalistas/${id}`, dados);
  }
}

@Injectable({ providedIn: 'root' })
export class HorarioService {
  constructor(private http: HttpClient) {}

  listar(quadraId?: number): Observable<HorarioSemanal[]> {
    const params = quadraId ? new HttpParams().set('quadra_id', quadraId) : undefined;
    return this.http.get<HorarioSemanal[]>(`${API}/horarios`, { params });
  }

  salvarSemana(quadraId: number, dias: DiaHorario[], aplicarTodas: boolean): Observable<HorarioSemanal[]> {
    return this.http.put<HorarioSemanal[]>(`${API}/horarios/${quadraId}`, { dias, aplicar_todas: aplicarTodas });
  }

  listarExcecoes(): Observable<ExcecaoHorario[]> {
    return this.http.get<ExcecaoHorario[]>(`${API}/horarios/excecoes`);
  }

  criarExcecao(dados: {
    data: string;
    quadra_id: number | null;
    fechado: boolean;
    hora_abertura?: string;
    hora_fechamento?: string;
    motivo?: string;
  }): Observable<ExcecaoHorario> {
    return this.http.post<ExcecaoHorario>(`${API}/horarios/excecoes`, dados);
  }

  removerExcecao(id: number): Observable<void> {
    return this.http.delete<void>(`${API}/horarios/excecoes/${id}`);
  }
}

@Injectable({ providedIn: 'root' })
export class PrecoService {
  constructor(private http: HttpClient) {}

  listar(quadraId: number): Observable<FaixaPreco[]> {
    return this.http.get<FaixaPreco[]>(`${API}/precos`, { params: new HttpParams().set('quadra_id', quadraId) });
  }

  criar(dados: {
    quadra_id: number;
    dias_semana: number[];
    hora_inicio: string;
    hora_fim: string;
    valor_hora: number;
    aplicar_todas: boolean;
  }): Observable<FaixaPreco[]> {
    return this.http.post<FaixaPreco[]>(`${API}/precos`, dados);
  }

  remover(id: number): Observable<void> {
    return this.http.delete<void>(`${API}/precos/${id}`);
  }
}

@Injectable({ providedIn: 'root' })
export class EquipeService {
  constructor(private http: HttpClient) {}

  listar(): Observable<UsuarioEquipe[]> {
    return this.http.get<UsuarioEquipe[]>(`${API}/usuarios`);
  }

  criar(dados: { nome: string; email: string; senha: string; role: Papel }): Observable<UsuarioEquipe> {
    return this.http.post<UsuarioEquipe>(`${API}/usuarios`, dados);
  }

  atualizar(id: number, dados: { nome?: string; role?: Papel; ativo?: boolean; senha?: string }): Observable<UsuarioEquipe> {
    return this.http.patch<UsuarioEquipe>(`${API}/usuarios/${id}`, dados);
  }
}

@Injectable({ providedIn: 'root' })
export class HistoricoService {
  constructor(private http: HttpClient) {}

  listar(pagina = 1, busca = ''): Observable<RegistroHistorico[]> {
    let params = new HttpParams().set('pagina', pagina);
    if (busca) {
      params = params.set('busca', busca);
    }
    return this.http.get<RegistroHistorico[]>(`${API}/historico`, { params });
  }
}

@Injectable({ providedIn: 'root' })
export class ProfissionalService {
  constructor(private http: HttpClient) {}

  listar(): Observable<Profissional[]> {
    return this.http.get<Profissional[]>(`${API}/funcionarios`);
  }

  criar(dados: { nome: string; salario: number }): Observable<Profissional> {
    return this.http.post<Profissional>(`${API}/funcionarios`, dados);
  }

  atualizar(id: number, dados: Partial<Profissional>): Observable<Profissional> {
    return this.http.put<Profissional>(`${API}/funcionarios/${id}`, dados);
  }
}

@Injectable({ providedIn: 'root' })
export class RelatorioService {
  constructor(private http: HttpClient) {}

  completo(dataInicio: string, dataFim: string, tipos: TipoRelatorio[]): Observable<RelatoriosCompletos> {
    const params = new HttpParams().set('data_inicio', dataInicio).set('data_fim', dataFim).set('tipos', tipos.join(','));
    return this.http.get<RelatoriosCompletos>(`${API}/relatorios/completo`, { params });
  }
}
