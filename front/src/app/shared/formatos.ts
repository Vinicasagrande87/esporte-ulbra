// Funcoes de formatacao usadas em varias telas (datas, dinheiro, telefone, links de WhatsApp).
// Tudo no fuso de Brasilia, igual a API.

export const DIAS_SEMANA = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const DIAS_SEMANA_CURTO = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

// Data de hoje (YYYY-MM-DD) no fuso de Brasilia
export function hojeISO(): string {
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
}

// Soma dias a uma data YYYY-MM-DD
export function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// 0 = domingo ... 6 = sabado
export function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

// "2026-12-10" -> "10/12/2026"
export function dataBR(data: string | null | undefined): string {
  return data ? data.slice(0, 10).split('-').reverse().join('/') : '';
}

// "2026-12-10" -> "quinta, 10/12"
export function dataCurta(data: string): string {
  const [, mes, dia] = data.split('-');
  return `${DIAS_SEMANA[diaDaSemana(data)].toLowerCase()}, ${dia}/${mes}`;
}

// "2026-12" -> "dezembro de 2026"
export function mesPorExtenso(mes: string): string {
  const [ano, numero] = mes.split('-').map(Number);
  return `${MESES[numero - 1]} de ${ano}`;
}

// 1234.5 -> "R$ 1.234,50"
export function moeda(valor: number | string | null | undefined): string {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// "51999998888" -> "(51) 99999-8888"
export function telefoneBR(telefone: string | null | undefined): string {
  const d = String(telefone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone || '';
}

// Link do WhatsApp com a mensagem ja escrita (numero com DDD; o 55 do Brasil e colocado se faltar)
export function linkWhatsApp(telefone: string | null | undefined, mensagem: string): string | null {
  let d = String(telefone || '').replace(/\D/g, '');
  if (d.length < 10) return null;
  if (d.length <= 11) d = `55${d}`;
  return `https://wa.me/${d}?text=${encodeURIComponent(mensagem)}`;
}

// Dias de um mes "YYYY-MM" (lista de YYYY-MM-DD)
export function diasDoMes(mes: string): string[] {
  const [ano, numero] = mes.split('-').map(Number);
  const total = new Date(Date.UTC(ano, numero, 0)).getUTCDate();
  return Array.from({ length: total }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`);
}

// Mes seguinte/anterior de "YYYY-MM"
export function somarMeses(mes: string, quantidade: number): string {
  const [ano, numero] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(ano, numero - 1 + quantidade, 1));
  return d.toISOString().slice(0, 7);
}

// Mensagem de erro amigavel a partir da resposta da API ({ erro: "..." })
export function mensagemErro(erro: any, padrao = 'Não foi possível concluir. Tente novamente.'): string {
  return erro?.error?.erro || padrao;
}
