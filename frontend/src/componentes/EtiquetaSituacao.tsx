/**
 * Etiqueta de criticidade do paciente: cor, símbolo e texto juntos.
 *
 * As classes vêm de `src/severidade.ts`; ver lá a nota sobre por que a cor nunca
 * carrega a informação sozinha.
 */

import { ESTILOS_SEVERIDADE } from "../severidade";
import { RotuloSituacaoAlerta, type SituacaoAlerta } from "../types";

export function EtiquetaSituacao({ situacao }: { situacao: SituacaoAlerta }) {
  const estilo = ESTILOS_SEVERIDADE[situacao];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${estilo.etiqueta}`}
    >
      <span aria-hidden="true">{estilo.simbolo}</span>
      {RotuloSituacaoAlerta[situacao]}
    </span>
  );
}
