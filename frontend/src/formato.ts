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

/** Plural simples: `contar(1, "dia")` → `"1 dia"`, `contar(3, "dia")` → `"3 dias"`. */
export function contar(quantidade: number, singular: string, plural?: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : (plural ?? `${singular}s`)}`;
}
