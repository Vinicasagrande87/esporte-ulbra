// Representa um usuario autenticado (admin ou cliente)
export interface Usuario {
  id: number; // identificador unico do usuario
  nome: string; // nome de exibicao
  email: string; // usado para login
  role: 'admin' | 'cliente'; // define o papel de acesso no sistema
}

// Resposta devolvida pela API nas rotas de login/registro
export interface RespostaAutenticacao {
  usuario: Usuario; // dados basicos do usuario autenticado
  token: string; // token JWT usado nas proximas requisicoes
}
