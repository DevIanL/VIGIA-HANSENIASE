/** Etiqueta colorida da situação da pessoa (`status_geral`), igual em todas as listas. */

import { RotuloStatusGeral, type StatusGeral } from "../types";

const CORES_STATUS: Record<StatusGeral, string> = {
  EM_TRATAMENTO: "bg-teal-100 text-teal-800",
  SUSPEITO: "bg-amber-100 text-amber-900",
  CONTATO: "bg-cyan-100 text-cyan-900",
  MONITORAMENTO: "bg-sky-100 text-sky-900",
  POS_ALTA: "bg-violet-100 text-violet-900",
  DESCARTADO: "bg-slate-200 text-slate-700",
  ABANDONO: "bg-red-100 text-red-900",
  OBITO: "bg-slate-800 text-white",
  TRANSFERIDO: "bg-slate-200 text-slate-700",
};

export function EtiquetaStatus({ status }: { status: StatusGeral }) {
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${CORES_STATUS[status]}`}
    >
      {RotuloStatusGeral[status]}
    </span>
  );
}
