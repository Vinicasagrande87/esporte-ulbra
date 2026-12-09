// Usuario da equipe autenticado (so a equipe tem login; o cliente reserva com nome e telefone)
export interface Usuario {
  id: number;
  nome: string;
  email: string;
  role: 'admin' | 'funcionario'; // admin = tudo; funcionario = so reservas e mensalistas
}

// Resposta devolvida pela API no login
export interface RespostaAutenticacao {
  usuario: Usuario;
  token: string;
}
