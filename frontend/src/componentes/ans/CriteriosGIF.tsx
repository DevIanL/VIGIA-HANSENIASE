/**
 * Legenda oficial do Grau de Incapacidade Física, para consulta durante o exame.
 *
 * Os textos vêm de `GET /api/ans/estrutura/` (`CRITERIOS_GIF` em `vigilancia/ans.py`).
 * São apenas explicação: o grau exibido é sempre o calculado pelo servidor.
 */

import type { IEstruturaANS } from "../../types";
import { estiloDoGrau as estilo } from "../estiloGrau";

type Segmento = "olhos" | "maos" | "pes";

const NOME_DO_SEGMENTO: Record<Segmento, string> = {
  olhos: "Olhos",
  maos: "Mãos",
  pes: "Pés",
};

export function CriteriosGIF({ estrutura }: { estrutura: IEstruturaANS }) {
  const { graus, notas } = estrutura.criterios_gif;
  return (
    <details className="group rounded-xl border border-slate-200 bg-white">
      <summary className="cursor-pointer select-none rounded-xl px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50">
        Critérios do Grau de Incapacidade Física
        <span className="ml-2 text-xs font-normal text-slate-500 group-open:hidden">
          (legenda oficial — clique para abrir)
        </span>
      </summary>
      <div className="space-y-3 border-t border-slate-200 p-4">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="w-20 py-2 font-medium">
                  Grau
                </th>
                {(Object.keys(NOME_DO_SEGMENTO) as Segmento[]).map((s) => (
                  <th key={s} scope="col" className="py-2 font-medium">
                    {NOME_DO_SEGMENTO[s]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 align-top">
              {graus.map((g) => {
                const e = estilo(g.grau);
                return (
                  <tr key={g.grau}>
                    <th scope="row" className="py-2 pr-2 text-left">
                      <span className={`rounded border px-2 py-0.5 font-bold ${e.caixa} ${e.texto}`}>
                        {g.grau}
                      </span>
                    </th>
                    <td className="py-2 pr-3 text-slate-700">{g.olhos}</td>
                    <td className="py-2 pr-3 text-slate-700">{g.maos}</td>
                    <td className="py-2 text-slate-700">{g.pes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
          {notas.map((nota) => (
            <li key={nota}>{nota}</li>
          ))}
        </ul>
      </div>
    </details>
  );
}

/** ⓘ ao lado de um título: o critério de cada grau para aquele segmento. */
export function DicaCriterio({
  estrutura,
  segmento,
}: {
  estrutura: IEstruturaANS;
  segmento: Segmento | "membros";
}) {
  const segmentos: Segmento[] = segmento === "membros" ? ["maos", "pes"] : [segmento];
  const texto = estrutura.criterios_gif.graus
    .map((g) =>
      segmentos
        .map((s) => `Grau ${g.grau}${segmentos.length > 1 ? ` (${NOME_DO_SEGMENTO[s]})` : ""}: ${g[s]}`)
        .join("\n"),
    )
    .join("\n\n");
  return (
    <span
      role="img"
      tabIndex={0}
      title={texto}
      aria-label={`Critérios do grau de incapacidade. ${texto}`}
      className="ml-1.5 inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-slate-400 align-middle text-[10px] font-bold normal-case text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500"
    >
      i
    </span>
  );
}
