/**
 * Linha de cabeçalho em que clicar numa coluna ordena por ela (▲/▼).
 *
 * `ordem` de cada coluna é o `ordering` **crescente** da API; o segundo clique
 * inverte. Os campos precisam constar em `ordering_fields` do ViewSet — o DRF
 * ignora em silêncio uma ordenação que não conhece.
 */

export interface Coluna {
  rotulo: string;
  ordem?: string;
  /** Classes extras do `<th>` (ex.: alinhamento). */
  classe?: string;
  /** Só para leitores de tela (ex.: a coluna de ações). */
  oculto?: boolean;
}

const inverter = (ordem: string) => (ordem.startsWith("-") ? ordem.slice(1) : `-${ordem}`);

export function CabecalhoOrdenavel({
  colunas,
  ordem,
  aoOrdenar,
}: {
  colunas: readonly Coluna[];
  ordem: string;
  aoOrdenar: (ordem: string) => void;
}) {
  return (
    <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
      <tr>
        {colunas.map((coluna) => {
          const classe = `px-4 py-2 font-medium ${coluna.classe ?? ""}`;
          if (!coluna.ordem) {
            return (
              <th key={coluna.rotulo} scope="col" className={classe}>
                {coluna.oculto ? <span className="sr-only">{coluna.rotulo}</span> : coluna.rotulo}
              </th>
            );
          }
          const crescente = ordem === coluna.ordem;
          const decrescente = ordem === inverter(coluna.ordem);
          const alvo = coluna.ordem;
          return (
            <th
              key={coluna.rotulo}
              scope="col"
              aria-sort={crescente ? "ascending" : decrescente ? "descending" : "none"}
              className={classe}
            >
              <button
                type="button"
                onClick={() => aoOrdenar(crescente ? inverter(alvo) : alvo)}
                className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-teal-800"
              >
                {coluna.rotulo}
                <span aria-hidden="true" className="w-3 text-teal-700">
                  {crescente ? "▲" : decrescente ? "▼" : ""}
                </span>
              </button>
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
