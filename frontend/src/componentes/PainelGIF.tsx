/**
 * Painel do Grau de Incapacidade Física.
 *
 * Mostra o que o backend calculou — nunca recalcula. `calcular_gif` vive em
 * `vigilancia/ans.py` e é a única fonte do grau.
 *
 * Espelha a tabela de resultados do formulário: cada segmento com o lado direito e
 * o esquerdo (a–f), o maior grau e a soma a+b+c+d+e+f.
 *
 * **Cinza não é verde.** Lado não avaliado aparece como "—", e não como grau 0:
 * declarar ausência de incapacidade sobre uma ficha em branco seria um falso
 * negativo, e é justamente o erro que o cálculo foi escrito para evitar.
 */

import type { GrauIncapacidade, IAvaliacaoNeurologica } from "../types";

const ESTILOS: Record<"0" | "1" | "2" | "vazio", { caixa: string; texto: string }> = {
  "0": { caixa: "border-teal-200 bg-teal-50", texto: "text-teal-900" },
  "1": { caixa: "border-amber-200 bg-amber-50", texto: "text-amber-900" },
  "2": { caixa: "border-red-200 bg-red-50", texto: "text-red-900" },
  vazio: { caixa: "border-slate-200 bg-slate-50", texto: "text-slate-500" },
};

const DESCRICOES: Record<0 | 1 | 2, string> = {
  0: "sem incapacidade",
  1: "sensibilidade ou força reduzida",
  2: "deficiência visível",
};

function estilo(valor: GrauIncapacidade) {
  return ESTILOS[valor === null ? "vazio" : (String(valor) as "0" | "1" | "2")];
}

function Lado({ letra, rotulo, valor }: { letra: string; rotulo: string; valor: GrauIncapacidade }) {
  const e = estilo(valor);
  return (
    <div className={`flex-1 rounded-md border px-2 py-1.5 text-center ${e.caixa}`}>
      <div className="text-[11px] font-medium text-slate-500">
        {rotulo} ({letra})
      </div>
      <div className={`text-xl font-bold tabular-nums ${e.texto}`}>{valor ?? "—"}</div>
    </div>
  );
}

function Segmento({
  titulo,
  direito,
  esquerdo,
  letras,
}: {
  titulo: string;
  direito: GrauIncapacidade;
  esquerdo: GrauIncapacidade;
  letras: [string, string];
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-2">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {titulo}
      </div>
      <div className="flex gap-2">
        <Lado letra={letras[0]} rotulo="D" valor={direito} />
        <Lado letra={letras[1]} rotulo="E" valor={esquerdo} />
      </div>
    </div>
  );
}

export function PainelGIF({ avaliacao }: { avaliacao: IAvaliacaoNeurologica | null }) {
  const maior = avaliacao?.grau_incapacidade_maior ?? null;
  const soma = avaliacao?.soma_graus_incapacidade ?? null;
  const e = estilo(maior);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Grau de Incapacidade Física</h2>
        <span className="text-xs text-slate-500">
          {avaliacao === null
            ? "calculado ao salvar a avaliação"
            : "calculado a partir dos achados — não editável"}
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Segmento
          titulo="Olhos"
          letras={["a", "b"]}
          direito={avaliacao?.grau_incapacidade_olho_direito ?? null}
          esquerdo={avaliacao?.grau_incapacidade_olho_esquerdo ?? null}
        />
        <Segmento
          titulo="Mãos"
          letras={["c", "d"]}
          direito={avaliacao?.grau_incapacidade_mao_direita ?? null}
          esquerdo={avaliacao?.grau_incapacidade_mao_esquerda ?? null}
        />
        <Segmento
          titulo="Pés"
          letras={["e", "f"]}
          direito={avaliacao?.grau_incapacidade_pe_direito ?? null}
          esquerdo={avaliacao?.grau_incapacidade_pe_esquerdo ?? null}
        />
        <div className={`rounded-lg border p-2 ring-1 ring-slate-300 ${e.caixa}`}>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Maior grau
          </div>
          <div className={`text-2xl font-bold tabular-nums ${e.texto}`}>{maior ?? "—"}</div>
          <div className={`text-xs ${e.texto} opacity-80`}>
            {maior === null ? "não avaliado" : DESCRICOES[maior]}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Soma (a+b+c+d+e+f)
          </div>
          <div className="text-2xl font-bold tabular-nums text-slate-800">{soma ?? "—"}</div>
          <div className="text-xs text-slate-500">
            {soma === null ? "exige os seis lados avaliados" : "de 0 a 12"}
          </div>
        </div>
      </div>
    </section>
  );
}
