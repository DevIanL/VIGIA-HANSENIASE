/**
 * Cores do Grau de Incapacidade Física, compartilhadas pelo painel, pela tabela de
 * resultados e pela legenda da ANS. **Cinza não é verde:** "não avaliado" tem cor
 * própria, para nunca ser lido como grau 0.
 */

import type { GrauIncapacidade } from "../types";

const ESTILOS: Record<"0" | "1" | "2" | "vazio", { caixa: string; texto: string }> = {
  "0": { caixa: "border-teal-200 bg-teal-50", texto: "text-teal-900" },
  "1": { caixa: "border-amber-200 bg-amber-50", texto: "text-amber-900" },
  "2": { caixa: "border-red-200 bg-red-50", texto: "text-red-900" },
  vazio: { caixa: "border-slate-200 bg-slate-50", texto: "text-slate-500" },
};

export function estiloDoGrau(valor: GrauIncapacidade): { caixa: string; texto: string } {
  return ESTILOS[valor === null ? "vazio" : (String(valor) as "0" | "1" | "2")];
}
