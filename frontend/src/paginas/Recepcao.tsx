/**
 * Fila da recepção — o que passou pelo balcão.
 *
 * O ambulatório opera em porta aberta no turno da manhã, então o recorte padrão é o
 * dia de hoje. O filtro "todas" existe para conferência de produtividade, onde os
 * casos descartados precisam continuar visíveis: eles são parte da conta.
 *
 * Não há botão de excluir, de propósito. A triagem é registro de produtividade do
 * serviço; apagar uma entrada destruiria a estatística que a torna útil. Correções
 * se fazem editando o desfecho.
 */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { listarTriagens } from "../api/recursos";
import { contar, formatarData } from "../formato";
import {
  DesfechoTriagem,
  RotuloDesfechoTriagem,
  RotuloOrigemEncaminhamento,
  type ITriagem,
} from "../types";

function hojeISO(): string {
  // Data local: `toISOString()` devolveria UTC e, à noite, o "hoje" de Brasília
  // já seria o dia seguinte lá.
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

function horaDe(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function EtiquetaDesfecho({ desfecho }: { desfecho: DesfechoTriagem }) {
  const descartado = desfecho === DesfechoTriagem.DESCARTADO;
  return (
    <span
      className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
        descartado ? "bg-slate-200 text-slate-700" : "bg-teal-100 text-teal-800"
      }`}
    >
      {RotuloDesfechoTriagem[desfecho]}
    </span>
  );
}

function Linha({ triagem }: { triagem: ITriagem }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3 tabular-nums text-slate-600">
        {horaDe(triagem.data_hora_atendimento)}
      </td>
      <td className="px-4 py-3 font-medium">{triagem.pessoa_nome}</td>
      <td className="px-4 py-3 text-slate-600">
        {RotuloOrigemEncaminhamento[triagem.origem_encaminhamento]}
      </td>
      <td className="px-4 py-3">
        <EtiquetaDesfecho desfecho={triagem.desfecho} />
      </td>
      <td className="max-w-xs truncate px-4 py-3 text-slate-500" title={triagem.observacoes_iniciais}>
        {triagem.observacoes_iniciais || "—"}
      </td>
      <td className="px-4 py-3 text-right">
        <Link
          to={`/recepcao/${triagem.id_triagem}`}
          className="text-sm font-medium text-teal-700 underline"
        >
          Editar
        </Link>
      </td>
    </tr>
  );
}

export function Recepcao() {
  const [somenteHoje, setSomenteHoje] = useState(true);
  const hoje = hojeISO();

  const triagens = useQuery({
    queryKey: ["triagens", somenteHoje ? hoje : "todas"],
    queryFn: () =>
      listarTriagens(
        somenteHoje
          ? { data_hora_atendimento__date: hoje, ordering: "-data_hora_atendimento" }
          : { ordering: "-data_hora_atendimento" },
      ),
  });

  const lista = triagens.data?.results ?? [];
  const descartados = lista.filter((t) => t.desfecho === DesfechoTriagem.DESCARTADO).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Recepção</h1>
          <p className="text-sm text-slate-500">
            {somenteHoje ? `Entradas de ${formatarData(hoje)}` : "Todas as entradas"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
            <button
              type="button"
              onClick={() => setSomenteHoje(true)}
              className={`rounded px-3 py-1 font-medium transition ${somenteHoje ? "bg-teal-700 text-white" : "text-slate-600"}`}
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={() => setSomenteHoje(false)}
              className={`rounded px-3 py-1 font-medium transition ${somenteHoje ? "text-slate-600" : "bg-teal-700 text-white"}`}
            >
              Todas
            </button>
          </div>
          <Link
            to="/recepcao/nova"
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
          >
            Nova entrada
          </Link>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Atendimentos</h2>
          <span className="text-xs text-slate-500">
            {contar(triagens.data?.count ?? 0, "entrada")}
            {descartados > 0 && ` · ${descartados} descartada${descartados > 1 ? "s" : ""}`}
          </span>
        </header>

        {triagens.isPending ? (
          <p className="px-4 py-10 text-center text-slate-500">Carregando…</p>
        ) : triagens.isError ? (
          <p role="alert" className="px-4 py-10 text-center text-red-800">
            {triagens.error.message}
          </p>
        ) : lista.length === 0 ? (
          <p className="px-4 py-10 text-center text-slate-500">
            {somenteHoje
              ? "Nenhuma entrada registrada hoje."
              : "Nenhuma entrada registrada."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Hora</th>
                  <th scope="col" className="px-4 py-2 font-medium">Pessoa</th>
                  <th scope="col" className="px-4 py-2 font-medium">Origem</th>
                  <th scope="col" className="px-4 py-2 font-medium">Desfecho</th>
                  <th scope="col" className="px-4 py-2 font-medium">Observações</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map((t) => (
                  <Linha key={t.id_triagem} triagem={t} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {descartados > 0 && (
        <p className="text-sm text-slate-500">
          Os {contar(descartados, "caso descartado", "casos descartados")} continuam
          listados de propósito: eles encerram a jornada clínica, mas seguem contando
          como produtividade do serviço.
        </p>
      )}
    </div>
  );
}
