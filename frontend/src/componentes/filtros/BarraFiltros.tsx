/**
 * Busca + "+ Filtro" + chips dos filtros ativos.
 *
 * A tela só mostra o que está em uso: cada filtro aplicado vira um chip que pode
 * ser reaberto (clique) ou removido (×). As dimensões disponíveis ficam no menu.
 */

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { listarUnidades } from "../../api/recursos";
import { formatarData } from "../../formato";
import type { IUnidadeSaude } from "../../types";
import { gruposDe, parametrosDo, type DefinicaoFiltro } from "./definicoes";
import { EditorFiltro } from "./EditorFiltro";
import type { EstadoFiltros } from "./useFiltrosNaUrl";

const MENU = "__menu__";

/** Texto do chip: "Sexo: Feminino", "Idade: 18–54 anos", "Bairro: contém “centro”". */
function resumo(
  filtro: DefinicaoFiltro,
  valores: Record<string, string>,
  unidades: IUnidadeSaude[],
): string {
  switch (filtro.tipo) {
    case "multi":
    case "unidade": {
      const itens = valores[filtro.parametro].split(",");
      const rotulos = itens.map((v) =>
        filtro.tipo === "multi"
          ? (filtro.opcoes.find((o) => o.valor === v)?.rotulo ?? v)
          : (unidades.find((u) => u.id_unidade === v)?.nome_unidade ?? "unidade"),
      );
      return rotulos.length > 2
        ? `${rotulos.slice(0, 2).join(", ")} +${rotulos.length - 2}`
        : rotulos.join(", ");
    }
    case "texto":
      return `contém “${valores[filtro.parametro]}”`;
    case "booleano":
      return valores[filtro.parametro] === "true" ? "Sim" : "Não";
    case "intervalo-numero":
    case "intervalo-data": {
      const fmt = (v: string) => (filtro.tipo === "intervalo-data" ? formatarData(v) : v);
      const de = valores[filtro.de];
      const ate = valores[filtro.ate];
      const sufixo = filtro.unidade ? ` ${filtro.unidade}` : "";
      if (de && de === ate) return `em ${fmt(de)}${sufixo}`;
      if (de && ate) return `${fmt(de)} – ${fmt(ate)}${sufixo}`;
      if (de) return `a partir de ${fmt(de)}${sufixo}`;
      return `até ${fmt(ate)}${sufixo}`;
    }
  }
}

export function BarraFiltros({
  estado,
  placeholder,
  rotuloPadrao = "padrão do módulo",
}: {
  estado: EstadoFiltros;
  placeholder: string;
  /** Como o chip de um filtro que vale por padrão se identifica. */
  rotuloPadrao?: string;
}) {
  const { definicoes, valores, emPadrao } = estado;
  const [aberto, setAberto] = useState<string | null>(null);
  const caixa = useRef<HTMLDivElement>(null);

  const unidades = useQuery({
    queryKey: ["unidades"],
    queryFn: listarUnidades,
    enabled: definicoes.some((f) => f.tipo === "unidade"),
  });
  const listaUnidades = unidades.data?.results ?? [];

  // Clique fora ou Esc fecham o popover.
  useEffect(() => {
    if (aberto === null) return;
    const fora = (e: MouseEvent) => {
      if (!caixa.current?.contains(e.target as Node)) setAberto(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(null);
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  const ativos = definicoes.filter((f) => parametrosDo(f).some((p) => valores[p]));
  const disponiveis = definicoes.filter((f) => !ativos.includes(f));
  const emEdicao = definicoes.find((f) => f.chave === aberto);

  const remover = (filtro: DefinicaoFiltro) =>
    estado.definirFiltros(Object.fromEntries(parametrosDo(filtro).map((p) => [p, undefined])));

  return (
    <div ref={caixa} className="relative space-y-3">
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={estado.busca}
          onChange={(e) => estado.definirBusca(e.target.value)}
          placeholder={placeholder}
          aria-label="Buscar pessoa"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        />
        <button
          type="button"
          onClick={() => setAberto(aberto === MENU ? null : MENU)}
          aria-expanded={aberto === MENU}
          aria-haspopup="menu"
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-teal-500 hover:text-teal-800"
        >
          <span aria-hidden="true" className="text-base leading-none">+</span> Filtro
        </button>
      </div>

      {(ativos.length > 0 || estado.algumFiltro) && (
        <ul className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
          {ativos.map((f) => {
            const padrao = emPadrao.has(f.chave);
            return (
              <li
                key={f.chave}
                className={`inline-flex items-center rounded-full border text-xs ${
                  padrao
                    ? "border-dashed border-slate-300 bg-white text-slate-600"
                    : "border-teal-200 bg-teal-50 text-teal-900"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setAberto(f.chave)}
                  className="py-1 pl-3 pr-1.5 text-left"
                  title="Editar filtro"
                >
                  <span className="font-semibold">{f.rotulo}</span>
                  {padrao && ` (${rotuloPadrao})`}: {resumo(f, valores, listaUnidades)}
                </button>
                <button
                  type="button"
                  onClick={() => remover(f)}
                  aria-label={`Remover filtro ${f.rotulo}`}
                  className="rounded-full px-2 py-1 text-sm leading-none hover:text-red-700"
                >
                  ×
                </button>
              </li>
            );
          })}
          {estado.algumFiltro && (
            <li>
              <button
                type="button"
                onClick={estado.limpar}
                className="px-1 text-xs text-slate-500 underline hover:text-slate-800"
              >
                Limpar tudo
              </button>
            </li>
          )}
        </ul>
      )}

      {aberto !== null && (
        <div className="absolute left-0 top-12 z-20 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-3 shadow-lg sm:left-auto sm:right-0">
          {aberto === MENU ? (
            <div role="menu" className="max-h-96 space-y-3 overflow-y-auto">
              {disponiveis.length === 0 && (
                <p className="text-sm text-slate-500">Todos os filtros já estão em uso.</p>
              )}
              {gruposDe(definicoes).map((grupo) => {
                const doGrupo = disponiveis.filter((f) => f.grupo === grupo);
                if (doGrupo.length === 0) return null;
                return (
                  <div key={grupo}>
                    <p className="px-1.5 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                      {grupo}
                    </p>
                    {doGrupo.map((f) => (
                      <button
                        key={f.chave}
                        type="button"
                        role="menuitem"
                        onClick={() => setAberto(f.chave)}
                        className="block w-full rounded px-1.5 py-1.5 text-left text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-900"
                      >
                        {f.rotulo}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            emEdicao && (
              <EditorFiltro
                key={emEdicao.chave}
                filtro={emEdicao}
                valores={valores}
                unidades={listaUnidades}
                aoAplicar={(mudancas) => {
                  estado.definirFiltros(mudancas);
                  setAberto(null);
                }}
              />
            )
          )}
        </div>
      )}
    </div>
  );
}
