/**
 * Formatação de valores para exibição.
 */

import type { DataISO, Decimal } from "./types";

/**
 * Converte `"2026-09-10"` em `"10/09/2026"` recortando a string.
 *
 * Deliberadamente **não** usa `new Date(iso)`: o construtor interpreta uma data
 * pura como meia-noite UTC, que em Brasília é 21h do dia anterior. Uma dose
 * vencida em 10/09 apareceria como 09/09 na tela — erro de um dia num sistema
 * cujo alerta inteiro é contado em dias.
 */
export function formatarData(iso: DataISO | null): string {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

/** `"62.50"` vira `"62,5 kg"`. O DRF envia decimal como string. */
export function formatarPeso(valor: Decimal | null): string {
  if (!valor) return "—";
  return `${Number(valor).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} kg`;
}

/*
 * Telefone, cartão SUS e CPF chegam do backend só com dígitos (`normalizacao.py`): a
 * máscara é só de exibição. As funções aceitam número incompleto porque
 * também formatam o campo enquanto a pessoa digita.
 */

const soDigitos = (valor: string): string => valor.replace(/\D/g, "");

/** `"85999998888"` → `"(85) 99999-8888"`; fixo `"8533334444"` → `"(85) 3333-4444"`. */
export function formatarTelefone(valor: string): string {
  const d = soDigitos(valor).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : "";
  const ddd = `(${d.slice(0, 2)}) `;
  const numero = d.slice(2);
  // Celular tem 9 dígitos depois do DDD; fixo, 8. O hífen vai antes dos 4 finais.
  if (numero.length <= 4) return ddd + numero;
  const corte = numero.length === 9 ? 5 : 4;
  return `${ddd}${numero.slice(0, corte)}-${numero.slice(corte)}`;
}

/** `"898001234567890"` → `"898 0012 3456 7890"`, como vem impresso no cartão. */
export function formatarCartaoSus(valor: string | null): string {
  const d = soDigitos(valor ?? "").slice(0, 15);
  return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 11), d.slice(11)].filter(Boolean).join(" ");
}

/** `"52998224725"` → `"529.982.247-25"`. */
export function formatarCpf(valor: string | null): string {
  const d = soDigitos(valor ?? "").slice(0, 11);
  const corpo = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9)].filter(Boolean).join(".");
  return d.length > 9 ? `${corpo}-${d.slice(9)}` : corpo;
}

/** Leva ao estado só-dígitos o que foi digitado num campo mascarado. */
export function digitosDigitados(valor: string, maximo: number): string {
  return soDigitos(valor).slice(0, maximo);
}

/**
 * Termo de busca: um cartão SUS ou CPF digitado com espaço, ponto ou hífen vira só dígitos, que é
 * como está gravado. Nome passa intacto.
 */
export function termoDeBusca(termo: string): string {
  const limpo = termo.trim();
  return /^[\d\s.\-()/]+$/.test(limpo) ? soDigitos(limpo) : limpo;
}

/** Plural simples: `contar(1, "dia")` → `"1 dia"`, `contar(3, "dia")` → `"3 dias"`. */
export function contar(quantidade: number, singular: string, plural?: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : (plural ?? `${singular}s`)}`;
}
