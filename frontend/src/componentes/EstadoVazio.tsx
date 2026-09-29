/**
 * Moldura tracejada de "nada registrado ainda".
 *
 * Aba ou seção sem registro mostra isto em vez de um formulário em branco: uma ficha
 * vazia aberta por padrão parece um registro que já existe. O formulário só aparece
 * quando o profissional pede um registro novo.
 */

import type { ReactNode } from "react";

export function EstadoVazio({
  children,
  compacto = false,
}: {
  children: ReactNode;
  /** Versão menor, para seções dentro de uma aba. */
  compacto?: boolean;
}) {
  return (
    <p
      className={`rounded-xl border border-dashed border-slate-300 px-4 text-center text-slate-500 ${
        compacto ? "py-6 text-sm" : "py-12"
      }`}
    >
      {children}
    </p>
  );
}
