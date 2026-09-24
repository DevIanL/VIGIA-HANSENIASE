/**
 * Cabeçalho das telas de entrada de cada módulo.
 *
 * As telas de Pessoas e das avaliações partilham a mesma tabela; é este cabeçalho —
 * cor, ícone e a explicação do que se faz ali — que deixa claro em qual módulo se está.
 */

import type { Modulo } from "../avaliacoes";

export function CabecalhoModulo({
  modulo,
  icone: Icone,
  instrucao,
}: {
  modulo: Modulo;
  icone: () => React.ReactNode;
  instrucao: string;
}) {
  const { cores } = modulo;
  return (
    <header className={`rounded-xl border p-5 ${cores.faixa}`}>
      <div className="flex items-start gap-4">
        <span className={`rounded-lg p-2.5 ${cores.icone}`}>
          <Icone />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className={`text-2xl font-bold tracking-tight ${cores.titulo}`}>
            {modulo.rotulo}
          </h1>
          <p className="mt-1 text-sm text-slate-700">{modulo.descricao}</p>
          {modulo.calcula && (
            <p className="mt-2 text-sm text-slate-600">
              <span className={`font-semibold ${cores.titulo}`}>O sistema calcula:</span>{" "}
              {modulo.calcula}
            </p>
          )}
          <p className="mt-3 text-xs font-medium uppercase tracking-wide text-slate-500">
            {instrucao}
          </p>
        </div>
      </div>
    </header>
  );
}
