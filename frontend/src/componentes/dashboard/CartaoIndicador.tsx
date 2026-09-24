/**
 * Indicador do Ministério da Saúde: a porcentagem, de onde ela veio e a fórmula.
 *
 * A fórmula fica à vista (e não só num tooltip) porque uma proporção sem denominador
 * engana: "100% de cura" com uma alta no período não é o mesmo que com cinquenta.
 */

import type { IIndicadorMS } from "../../types";

export function CartaoIndicador({ indicador }: { indicador: IIndicadorMS }) {
  const semDados = indicador.valor === null;
  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4">
      <div className="text-sm font-medium text-slate-600">{indicador.titulo}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums text-slate-900">
        {semDados ? "—" : `${indicador.valor?.toLocaleString("pt-BR")}%`}
      </div>
      <div className="text-xs text-slate-500">
        {semDados
          ? "sem dados no período"
          : `${indicador.numerador} de ${indicador.denominador}`}
      </div>
      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer select-none hover:text-slate-700">Fórmula</summary>
        <p className="mt-1 leading-relaxed">{indicador.formula}</p>
      </details>
    </div>
  );
}
