/**
 * Estado de uma tabela com barra de filtros, guardado na URL.
 *
 * Recarregar a página, usar o botão "voltar" ou mandar o link para um colega
 * reabre o mesmo recorte. Os nomes dos parâmetros são os da API (ver
 * `definicoes.ts`), mais `busca`, `ordem` e `pagina`.
 */

import { useSearchParams } from "react-router-dom";

import { termoDeBusca } from "../../formato";
import { parametrosDo, type DefinicaoFiltro } from "./definicoes";

/**
 * Valor de URL que desliga um padrão.
 *
 * Sem ele, "parâmetro ausente" teria de significar duas coisas: "use o padrão" ao
 * abrir a tela e "sem filtro" depois que o usuário remove o chip.
 */
const DESLIGADO = "todas";

export type Mudancas = Record<string, string | undefined>;

export function useFiltrosNaUrl({
  definicoes,
  padroes = {},
  ordemPadrao,
}: {
  definicoes: readonly DefinicaoFiltro[];
  /** Valor de cada parâmetro quando ele não está na URL (ex.: o recorte do módulo). */
  padroes?: Record<string, string>;
  ordemPadrao: string;
}) {
  const [url, setUrl] = useSearchParams();
  const parametrosDeFiltro = definicoes.flatMap(parametrosDo);
  const temPadrao = (p: string) => Boolean(padroes[p]);

  const valores: Record<string, string> = {};
  for (const parametro of parametrosDeFiltro) {
    const naUrl = url.get(parametro);
    valores[parametro] =
      naUrl === null ? (padroes[parametro] ?? "") : naUrl === DESLIGADO ? "" : naUrl;
  }

  /** Filtros que estão valendo só por causa do padrão (o usuário não mexeu neles). */
  const emPadrao = new Set(
    definicoes
      .filter((f) => {
        const ps = parametrosDo(f);
        return ps.some(temPadrao) && ps.every((p) => !url.has(p));
      })
      .map((f) => f.chave),
  );

  const busca = url.get("busca") ?? "";
  const ordem = url.get("ordem") ?? ordemPadrao;
  const pagina = Math.max(1, Number(url.get("pagina")) || 1);

  /** Aplica as mudanças; qualquer uma delas, exceto a própria página, volta à página 1. */
  function alterar(mudancas: Mudancas, substituir = false) {
    setUrl(
      (anterior) => {
        const proxima = new URLSearchParams(anterior);
        for (const [chave, valor] of Object.entries(mudancas)) {
          if (valor) proxima.set(chave, valor);
          else proxima.delete(chave);
        }
        if (!("pagina" in mudancas)) proxima.delete("pagina");
        return proxima;
      },
      { replace: substituir },
    );
  }

  /** Grava filtros; esvaziar um parâmetro que tem padrão o desliga em vez de restaurá-lo. */
  function definirFiltros(mudancas: Mudancas) {
    alterar(
      Object.fromEntries(
        Object.entries(mudancas).map(([p, v]) => [p, !v && temPadrao(p) ? DESLIGADO : v]),
      ),
    );
  }

  /** Remove todos os filtros e a busca; os padrões voltam a valer. */
  function limpar() {
    alterar(Object.fromEntries([...parametrosDeFiltro, "busca"].map((p) => [p, undefined])));
  }

  const parametrosApi: Record<string, string | number | undefined> = {
    ...valores,
    search: termoDeBusca(busca) || undefined,
    ordering: ordem,
    page: pagina,
  };

  // "Limpar tudo" só faz sentido se há algo além dos padrões.
  const algumFiltro =
    busca.trim() !== "" || parametrosDeFiltro.some((p) => url.has(p));

  return {
    definicoes,
    valores,
    emPadrao,
    busca,
    ordem,
    pagina,
    parametrosApi,
    algumFiltro,
    definirFiltros,
    limpar,
    // A busca substitui a entrada do histórico: senão cada tecla viraria um "voltar".
    definirBusca: (texto: string) => alterar({ busca: texto }, true),
    definirOrdem: (novaOrdem: string) =>
      alterar({ ordem: novaOrdem === ordemPadrao ? undefined : novaOrdem }),
    definirPagina: (novaPagina: number) =>
      alterar({ pagina: novaPagina > 1 ? String(novaPagina) : undefined }),
  };
}

export type EstadoFiltros = ReturnType<typeof useFiltrosNaUrl>;
