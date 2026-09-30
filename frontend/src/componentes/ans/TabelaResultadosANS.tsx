/**
 * Tabela de resultados da ANS — a parte final do formulário, uma linha por avaliação.
 *
 * Espelha as colunas do papel: data, Olhos D(a) E(b), Mãos D(c) E(d), Pés D(e) E(f),
 * Maior grau e Soma. É também a lista de avaliações da aba: clicar numa linha abre a
 * ficha. Nada aqui é calculado — graus, soma e evolução chegam prontos do backend.
 */

import type { KeyboardEvent } from "react";

import { formatarData } from "../../formato";
import {
  RotuloMomentoAvaliacao,
  type GrauIncapacidade,
  type IAvaliacaoNeurologica,
} from "../../types";
import { estiloDoGrau as estilo } from "../estiloGrau";

const EVOLUCAO: Record<
  NonNullable<IAvaliacaoNeurologica["evolucao_soma"]>,
  { simbolo: string; rotulo: string; classe: string }
> = {
  PIOROU: { simbolo: "↑", rotulo: "piorou", classe: "text-red-700" },
  MELHOROU: { simbolo: "↓", rotulo: "melhorou", classe: "text-teal-700" },
  IGUAL: { simbolo: "=", rotulo: "igual", classe: "text-slate-500" },
};

function CelulaGrau({ valor }: { valor: GrauIncapacidade }) {
  const e = estilo(valor);
  return (
    <td className="px-1 py-1.5 text-center">
      <span
        className={`inline-block min-w-[1.75rem] rounded border px-1 font-semibold tabular-nums ${e.caixa} ${e.texto}`}
      >
        {valor ?? "—"}
      </span>
    </td>
  );
}

export function TabelaResultadosANS({
  avaliacoes,
  aberta,
  aoAbrir,
}: {
  avaliacoes: IAvaliacaoNeurologica[];
  /** Id da avaliação exibida abaixo, destacada na tabela. */
  aberta: string | null;
  aoAbrir: (id: string) => void;
}) {
  function teclar(evento: KeyboardEvent<HTMLTableRowElement>, id: string) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      aoAbrir(id);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">Resultados e grau de incapacidade</h2>
        <span className="text-xs text-slate-500">clique numa linha para abrir a avaliação</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th rowSpan={2} scope="col" className="py-1 text-left font-medium">
                Data
              </th>
              <th rowSpan={2} scope="col" className="py-1 text-left font-medium">
                Momento
              </th>
              <th colSpan={2} scope="colgroup" className="py-1 font-medium">
                Olhos
              </th>
              <th colSpan={2} scope="colgroup" className="py-1 font-medium">
                Mãos
              </th>
              <th colSpan={2} scope="colgroup" className="py-1 font-medium">
                Pés
              </th>
              <th rowSpan={2} scope="col" className="py-1 font-medium">
                Maior grau
              </th>
              <th rowSpan={2} scope="col" className="py-1 font-medium">
                Soma
              </th>
              <th rowSpan={2} scope="col" className="py-1 text-left font-medium">
                Profissional
              </th>
            </tr>
            <tr className="normal-case">
              {["D (a)", "E (b)", "D (c)", "E (d)", "D (e)", "E (f)"].map((c) => (
                <th key={c} scope="col" className="pb-1 font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {avaliacoes.map((a) => {
              const destacada = a.id_avaliacao_neurologica === aberta;
              const evolucao = a.evolucao_soma === null ? null : EVOLUCAO[a.evolucao_soma];
              return (
                <tr
                  key={a.id_avaliacao_neurologica}
                  tabIndex={0}
                  aria-selected={destacada}
                  onClick={() => aoAbrir(a.id_avaliacao_neurologica)}
                  onKeyDown={(e) => teclar(e, a.id_avaliacao_neurologica)}
                  className={`cursor-pointer transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-teal-500 ${
                    destacada ? "bg-teal-50" : "hover:bg-slate-50"
                  }`}
                >
                  <td className="py-1.5 pl-1 font-medium text-slate-800">
                    {formatarData(a.data_hora_avaliacao_neurologica.slice(0, 10))}
                  </td>
                  <td className="py-1.5 text-slate-600">
                    {RotuloMomentoAvaliacao[a.momento_avaliacao]}
                  </td>
                  <CelulaGrau valor={a.grau_incapacidade_olho_direito} />
                  <CelulaGrau valor={a.grau_incapacidade_olho_esquerdo} />
                  <CelulaGrau valor={a.grau_incapacidade_mao_direita} />
                  <CelulaGrau valor={a.grau_incapacidade_mao_esquerda} />
                  <CelulaGrau valor={a.grau_incapacidade_pe_direito} />
                  <CelulaGrau valor={a.grau_incapacidade_pe_esquerdo} />
                  <CelulaGrau valor={a.grau_incapacidade_maior} />
                  <td className="py-1.5 text-center font-semibold tabular-nums text-slate-800">
                    {a.soma_graus_incapacidade ?? "—"}
                    {evolucao !== null && (
                      <span
                        title={`Em relação à avaliação anterior: ${evolucao.rotulo}`}
                        className={`ml-1 text-xs ${evolucao.classe}`}
                      >
                        {evolucao.simbolo} {evolucao.rotulo}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 text-slate-600">{a.profissional_nome ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
