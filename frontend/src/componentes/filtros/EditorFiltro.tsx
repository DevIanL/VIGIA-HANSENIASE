/**
 * Corpo do popover que edita um filtro.
 *
 * Trabalha sobre um rascunho: nada vai para a URL (nem para a API) até o usuário
 * clicar em "Aplicar". Assim marcar três situações dispara uma consulta, e não três.
 */

import { useState } from "react";

import type { IUnidadeSaude } from "../../types";
import { parametrosDo, type DefinicaoFiltro } from "./definicoes";
import type { Mudancas } from "./useFiltrosNaUrl";

const CAMPO =
  "w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500";

function ListaDeMarcacao({
  opcoes,
  marcados,
  aoMudar,
}: {
  opcoes: { valor: string; rotulo: string }[];
  marcados: string[];
  aoMudar: (marcados: string[]) => void;
}) {
  const alternar = (valor: string) =>
    aoMudar(
      marcados.includes(valor) ? marcados.filter((m) => m !== valor) : [...marcados, valor],
    );
  return (
    <div className="max-h-64 space-y-0.5 overflow-y-auto">
      {opcoes.map((o) => (
        <label
          key={o.valor}
          className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-sm hover:bg-slate-50"
        >
          <input
            type="checkbox"
            checked={marcados.includes(o.valor)}
            onChange={() => alternar(o.valor)}
            className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
          />
          {o.rotulo}
        </label>
      ))}
    </div>
  );
}

export function EditorFiltro({
  filtro,
  valores,
  unidades,
  aoAplicar,
}: {
  filtro: DefinicaoFiltro;
  valores: Record<string, string>;
  unidades: IUnidadeSaude[];
  aoAplicar: (mudancas: Mudancas) => void;
}) {
  const parametros = parametrosDo(filtro);
  const [rascunho, setRascunho] = useState<Record<string, string>>(() =>
    Object.fromEntries(parametros.map((p) => [p, valores[p] ?? ""])),
  );
  const ativo = parametros.some((p) => valores[p]);
  const definir = (parametro: string, valor: string) =>
    setRascunho((r) => ({ ...r, [parametro]: valor }));

  const aplicar = () => aoAplicar(rascunho);
  const remover = () => aoAplicar(Object.fromEntries(parametros.map((p) => [p, undefined])));

  let corpo: React.ReactNode;
  switch (filtro.tipo) {
    case "multi":
    case "unidade": {
      const opcoes =
        filtro.tipo === "multi"
          ? filtro.opcoes
          : unidades.map((u) => ({ valor: u.id_unidade, rotulo: u.nome_unidade }));
      const atual = rascunho[filtro.parametro];
      corpo = (
        <ListaDeMarcacao
          opcoes={opcoes}
          marcados={atual ? atual.split(",") : []}
          aoMudar={(m) => definir(filtro.parametro, m.join(","))}
        />
      );
      break;
    }
    case "texto":
      corpo = (
        <input
          autoFocus
          value={rascunho[filtro.parametro]}
          onChange={(e) => definir(filtro.parametro, e.target.value)}
          placeholder="Contém…"
          aria-label={filtro.rotulo}
          className={CAMPO}
        />
      );
      break;
    case "booleano":
      corpo = (
        <div className="flex gap-4 text-sm">
          {[
            ["true", "Sim"],
            ["false", "Não"],
          ].map(([valor, rotulo]) => (
            <label key={valor} className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name={filtro.chave}
                checked={rascunho[filtro.parametro] === valor}
                onChange={() => definir(filtro.parametro, valor)}
                className="h-4 w-4 border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              {rotulo}
            </label>
          ))}
        </div>
      );
      break;
    case "intervalo-numero":
    case "intervalo-data": {
      const tipo = filtro.tipo === "intervalo-numero" ? "number" : "date";
      corpo = (
        <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
          {(
            [
              [filtro.de, "De"],
              [filtro.ate, "Até"],
            ] as const
          ).map(([parametro, rotulo]) => (
            <label key={parametro} className="space-y-1">
              <span>{rotulo}</span>
              <input
                type={tipo}
                min={tipo === "number" ? 0 : undefined}
                step={tipo === "number" ? 1 : undefined}
                value={rascunho[parametro]}
                onChange={(e) => definir(parametro, e.target.value)}
                className={CAMPO}
              />
            </label>
          ))}
        </div>
      );
      break;
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        aplicar();
      }}
      className="space-y-3"
    >
      <p className="text-sm font-semibold text-slate-800">{filtro.rotulo}</p>
      {corpo}
      <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
        {ativo ? (
          <button
            type="button"
            onClick={remover}
            className="text-sm text-slate-500 underline hover:text-red-700"
          >
            Remover filtro
          </button>
        ) : (
          <span />
        )}
        <button
          type="submit"
          className="rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
        >
          Aplicar
        </button>
      </div>
    </form>
  );
}
