/**
 * Painel do Grau de Incapacidade Física.
 *
 * Mostra o que o backend calculou — nunca recalcula. `classificar` vive em
 * `vigilancia/ans.py` e é a única fonte do grau.
 *
 * **Cinza não é verde.** Segmento não avaliado aparece como "—", e não como grau 0:
 * declarar ausência de incapacidade sobre uma ficha em branco seria um falso
 * negativo, e é justamente o erro que o cálculo foi escrito para evitar.
 */

import type { GrauIncapacidade } from "../types";

const ESTILOS: Record<"0" | "1" | "2" | "vazio", { caixa: string; texto: string }> = {
  "0": { caixa: "border-teal-200 bg-teal-50", texto: "text-teal-900" },
  "1": { caixa: "border-amber-200 bg-amber-50", texto: "text-amber-900" },
  "2": { caixa: "border-red-200 bg-red-50", texto: "text-red-900" },
  vazio: { caixa: "border-slate-200 bg-slate-50", texto: "text-slate-500" },
};

const DESCRICOES: Record<0 | 1 | 2, string> = {
  0: "sem incapacidade",
  1: "sensibilidade ou força reduzida",
  2: "deformidade ou dano visível",
};

function Grau({ rotulo, valor, forte = false }: { rotulo: string; valor: GrauIncapacidade; forte?: boolean }) {
  const chave = valor === null ? "vazio" : (String(valor) as "0" | "1" | "2");
  const estilo = ESTILOS[chave];
  return (
    <div className={`rounded-lg border p-3 ${estilo.caixa} ${forte ? "ring-1 ring-slate-300" : ""}`}>
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</div>
      <div className={`mt-0.5 text-2xl font-bold tabular-nums ${estilo.texto}`}>
        {valor === null ? "—" : valor}
      </div>
      <div className={`text-xs ${estilo.texto} opacity-80`}>
        {valor === null ? "não avaliado" : DESCRICOES[valor]}
      </div>
    </div>
  );
}

export function PainelGIF({
  olhos,
  maos,
  pes,
  maior,
}: {
  olhos: GrauIncapacidade;
  maos: GrauIncapacidade;
  pes: GrauIncapacidade;
  maior: GrauIncapacidade;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Grau de Incapacidade Física</h2>
        <span className="text-xs text-slate-500">
          calculado a partir dos achados — não editável
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Grau rotulo="Olhos" valor={olhos} />
        <Grau rotulo="Mãos" valor={maos} />
        <Grau rotulo="Pés" valor={pes} />
        <Grau rotulo="GIF (maior)" valor={maior} forte />
      </div>
    </section>
  );
}
