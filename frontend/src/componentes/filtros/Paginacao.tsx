/** Rodapé "Mostrando 26–50 de 137" com "‹ 1 … 4 5 6 … 12 ›". */

/** Espelha `PAGE_SIZE` do `REST_FRAMEWORK` em `core/settings.py`. */
export const POR_PAGINA = 25;

/** Páginas a mostrar: a primeira, a última e a vizinhança da atual; `null` é reticência. */
function paginasVisiveis(atual: number, total: number): (number | null)[] {
  const visiveis: (number | null)[] = [];
  for (let p = 1; p <= total; p++) {
    if (p === 1 || p === total || Math.abs(p - atual) <= 1) visiveis.push(p);
    else if (visiveis[visiveis.length - 1] !== null) visiveis.push(null);
  }
  return visiveis;
}

const BOTAO = "min-w-8 rounded-md px-2 py-1 text-sm disabled:cursor-default disabled:opacity-40";

export function Paginacao({
  pagina,
  total,
  aoMudar,
}: {
  pagina: number;
  total: number;
  aoMudar: (pagina: number) => void;
}) {
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const inicio = total === 0 ? 0 : (pagina - 1) * POR_PAGINA + 1;
  const fim = Math.min(pagina * POR_PAGINA, total);

  return (
    <nav
      aria-label="Paginação"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3"
    >
      <span className="text-xs text-slate-500">
        Mostrando {inicio}–{fim} de {total}
      </span>
      {paginas > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => aoMudar(pagina - 1)}
            disabled={pagina <= 1}
            aria-label="Página anterior"
            className={`${BOTAO} hover:bg-slate-100`}
          >
            ‹
          </button>
          {paginasVisiveis(pagina, paginas).map((p, i) =>
            p === null ? (
              <span key={`r${i}`} className="px-1 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => aoMudar(p)}
                aria-current={p === pagina ? "page" : undefined}
                className={`${BOTAO} ${
                  p === pagina ? "bg-teal-700 font-semibold text-white" : "hover:bg-slate-100"
                }`}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => aoMudar(pagina + 1)}
            disabled={pagina >= paginas}
            aria-label="Próxima página"
            className={`${BOTAO} hover:bg-slate-100`}
          >
            ›
          </button>
        </div>
      )}
    </nav>
  );
}
