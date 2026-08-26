// Representa uma quadra do complexo esportivo
export interface Quadra {
  id: number; // identificador unico
  estabelecimento_id: number; // complexo esportivo ao qual pertence
  nome: string; // ex: "Quadra de Volei 1"
  tipo_esporte: string; // ex: "volei", "futsal", "tenis"
  valor_hora: number; // preco fixo cobrado por hora de uso
  descricao?: string; // detalhes adicionais, opcional
  foto_url?: string; // link da foto de capa, opcional
  ativa: boolean | number; // sqlite guarda booleano como 0/1, por isso aceita os dois tipos
}
