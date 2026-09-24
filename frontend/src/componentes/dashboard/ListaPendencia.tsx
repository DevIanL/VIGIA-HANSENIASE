/**
 * Uma pendência operacional: contagem, o porquê e a lista nominal com link ao prontuário.
 *
 * A gravidade vem do backend e aparece como palavra ao lado da cor — cor sozinha não
 * carrega o significado.
 */

import { Link } from "react-router-dom";

import type { IPendencia } from "../../types";

const ESTILO = {
  alta: { borda: "border-red-200", etiqueta: "bg-red-100 text-red-800", rotulo: "Urgente" },
  media: { borda: "border-amber-200", etiqueta: "bg-amber-100 text-amber-900", rotulo: "Atenção" },
  baixa: { borda: "border-slate-200", etiqueta: "bg-slate-100 text-slate-700", rotulo: "Acompanhar" },
} as const;

export function ListaPendencia({ pendencia }: { pendencia: IPendencia }) {
  const estilo = ESTILO[pendencia.gravidade];
  const limpa = pendencia.total === 0;
  return (
    <details
      className={`group rounded-xl border bg-white ${limpa ? "border-slate-200" : estilo.borda}`}
    >
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">{pendencia.titulo}</span>
            {!limpa && (
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${estilo.etiqueta}`}>
                {estilo.rotulo}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">{pendencia.descricao}</p>
        </div>
        <div className="shrink-0 text-right">
          <div
            className={`text-2xl font-bold tabular-nums ${limpa ? "text-slate-300" : "text-slate-900"}`}
          >
            {pendencia.total}
          </div>
          {!limpa && (
            <div className="text-xs text-teal-700 group-open:hidden">ver lista</div>
          )}
        </div>
      </summary>

      {!limpa && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
          {pendencia.itens.map((item, i) => (
            <li key={`${item.id_pessoa}-${i}`} className="px-4 py-2">
              <Link
                to={`/pacientes/${item.id_pessoa}`}
                className="font-medium text-teal-800 hover:underline"
              >
                {item.nome}
              </Link>
              <div className="text-xs text-slate-500">{item.detalhe}</div>
            </li>
          ))}
          {pendencia.total > pendencia.itens.length && (
            <li className="px-4 py-2 text-xs text-slate-500">
              e mais {pendencia.total - pendencia.itens.length}…
            </li>
          )}
        </ul>
      )}
    </details>
  );
}
