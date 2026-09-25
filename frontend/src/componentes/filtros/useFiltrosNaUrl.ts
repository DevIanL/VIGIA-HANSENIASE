/**
 * Estado da tabela de pessoas guardado na URL.
 *
 * Recarregar a página, usar o botão "voltar" ou mandar o link para um colega
 * reabre o mesmo recorte. Os nomes dos parâmetros são os da API (ver
 * `definicoes.ts`), mais `busca`, `ordem` e `pagina`.
 */

import { useSearchParams } from "react-router-dom";

import type { StatusGeral } from "../../types";
import { FILTROS_PESSOA, parametrosDo } from "./definicoes";

const PARAMETRO_SITUACAO = "status_geral__in";

/**
 * Valor de URL que desliga o recorte padrão do módulo.
 *
 * Sem ele, "nenhum parâmetro de situação" teria de significar duas coisas: "use o
 * padrão" ao abrir a tela e "todas" depois que o usuário remove o chip.
 */
const TODAS = "todas";

export const ORDEM_PADRAO = "nome_completo";

const PARAMETROS_DE_FILTRO = FILTROS_PESSOA.flatMap(parametrosDo);

export type Mudancas = Record<string, string | undefined>;

export function useFiltrosNaUrl(statusPadrao: readonly StatusGeral[]) {
  const [url, setUrl] = useSearchParams();
  const temPadrao = statusPadrao.length > 0;

  const situacaoNaUrl = url.get(PARAMETRO_SITUACAO);
  const usandoPadrao = temPadrao && situacaoNaUrl === null;

  const valores: Record<string, string> = {};
  for (const parametro of PARAMETROS_DE_FILTRO) {
    valores[parametro] = url.get(parametro) ?? "";
  }
  valores[PARAMETRO_SITUACAO] = usandoPadrao
    ? statusPadrao.join(",")
    : situacaoNaUrl === TODAS
      ? ""
      : (situacaoNaUrl ?? "");

  const busca = url.get("busca") ?? "";
  const ordem = url.get("ordem") ?? ORDEM_PADRAO;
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

  /** Grava o valor de filtros; situação vazia com padrão de módulo vira "todas". */
  function definirFiltros(mudancas: Mudancas) {
    const ajustadas = { ...mudancas };
    if (PARAMETRO_SITUACAO in ajustadas && !ajustadas[PARAMETRO_SITUACAO] && temPadrao) {
      ajustadas[PARAMETRO_SITUACAO] = TODAS;
    }
    alterar(ajustadas);
  }

  /** Remove todos os filtros e a busca; a situação volta ao padrão do módulo. */
  function limpar() {
    alterar(Object.fromEntries([...PARAMETROS_DE_FILTRO, "busca"].map((p) => [p, undefined])));
  }

  const parametrosApi: Record<string, string | number | undefined> = {
    ...valores,
    search: busca.trim() || undefined,
    ordering: ordem,
    page: pagina,
  };

  const algumFiltro =
    busca.trim() !== "" ||
    PARAMETROS_DE_FILTRO.some((p) => valores[p] !== "" && !(p === PARAMETRO_SITUACAO && usandoPadrao));

  return {
    valores,
    usandoPadrao,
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
      alterar({ ordem: novaOrdem === ORDEM_PADRAO ? undefined : novaOrdem }),
    definirPagina: (novaPagina: number) =>
      alterar({ pagina: novaPagina > 1 ? String(novaPagina) : undefined }),
  };
}

export type EstadoFiltros = ReturnType<typeof useFiltrosNaUrl>;
