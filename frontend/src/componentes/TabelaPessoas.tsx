/**
 * Busca e tabela de pessoas do Master Patient Index.
 *
 * Usada pela aba Pacientes (que abre o prontuário completo) e pelas abas de
 * avaliação do painel (que abrem direto a avaliação escolhida). Só o destino do
 * link muda — a busca e os filtros são os mesmos.
 *
 * Filtros, ordem e página vivem na URL (`useFiltrosNaUrl`); quem filtra é sempre
 * o backend, inclusive as regras clínicas (idade, ficha SINAN atual, alerta PQT).
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { listarPessoas } from "../api/recursos";
import { contar, formatarData } from "../formato";
import { RotuloStatusGeral, StatusGeral, type IPessoa } from "../types";
import { BarraFiltros } from "./filtros/BarraFiltros";
import { Paginacao } from "./filtros/Paginacao";
import { useFiltrosNaUrl } from "./filtros/useFiltrosNaUrl";

const CORES_STATUS: Record<StatusGeral, string> = {
  EM_TRATAMENTO: "bg-teal-100 text-teal-800",
  SUSPEITO: "bg-amber-100 text-amber-900",
  CONTATO: "bg-cyan-100 text-cyan-900",
  MONITORAMENTO: "bg-sky-100 text-sky-900",
  POS_ALTA: "bg-violet-100 text-violet-900",
  DESCARTADO: "bg-slate-200 text-slate-700",
  ABANDONO: "bg-red-100 text-red-900",
  OBITO: "bg-slate-800 text-white",
  TRANSFERIDO: "bg-slate-200 text-slate-700",
};

/**
 * Colunas e o `ordering` crescente de cada uma. Idade crescente é nascimento
 * decrescente. Precisam constar em `ordering_fields` do `PessoaViewSet`.
 */
const COLUNAS: { rotulo: string; ordem?: string }[] = [
  { rotulo: "Pessoa", ordem: "nome_completo" },
  { rotulo: "Idade", ordem: "-data_nascimento" },
  { rotulo: "Situação", ordem: "status_geral" },
  { rotulo: "Territorialização", ordem: "unidade__nome_unidade" },
  { rotulo: "Telefone" },
];

const inverter = (ordem: string) => (ordem.startsWith("-") ? ordem.slice(1) : `-${ordem}`);

function Linha({ pessoa, destino }: { pessoa: IPessoa; destino: string }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3">
        <Link to={destino} className="font-medium text-teal-800 underline">
          {pessoa.nome_completo}
        </Link>
        <div className="text-xs text-slate-500">
          {formatarData(pessoa.data_nascimento)} · {pessoa.cartao_sus ?? "sem cartão SUS"}
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{pessoa.idade} anos</td>
      <td className="px-4 py-3">
        <span
          className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${CORES_STATUS[pessoa.status_geral]}`}
        >
          {RotuloStatusGeral[pessoa.status_geral]}
        </span>
      </td>
      <td className="px-4 py-3 text-slate-600">
        {pessoa.unidade_nome}
        <div className="text-xs text-slate-500">
          {pessoa.acs_referencia || "sem ACS vinculado"}
        </div>
      </td>
      <td className="px-4 py-3 text-slate-600">{pessoa.telefone || "—"}</td>
    </tr>
  );
}

export function TabelaPessoas({
  destino,
  statusPadrao = [],
}: {
  destino: (p: IPessoa) => string;
  /** Situações que a lista mostra ao abrir; vazio = todas. */
  statusPadrao?: readonly StatusGeral[];
}) {
  const estado = useFiltrosNaUrl(statusPadrao);

  const pessoas = useQuery({
    queryKey: ["pessoas", estado.parametrosApi],
    queryFn: () => listarPessoas(estado.parametrosApi),
    // Mantém a página anterior na tela enquanto a próxima carrega: sem piscar.
    placeholderData: keepPreviousData,
  });

  const lista = pessoas.data?.results ?? [];
  const total = pessoas.data?.count ?? 0;

  return (
    <div className="space-y-6">
      <BarraFiltros estado={estado} />

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Resultados</h2>
          <span className="text-xs text-slate-500">
            {pessoas.isFetching && !pessoas.isPending ? "Atualizando… · " : ""}
            {contar(total, "pessoa")}
          </span>
        </header>

        {pessoas.isPending ? (
          <p className="px-4 py-10 text-center text-slate-500">Carregando…</p>
        ) : pessoas.isError ? (
          <p role="alert" className="px-4 py-10 text-center text-red-800">
            {pessoas.error.message}
          </p>
        ) : lista.length === 0 ? (
          <p className="px-4 py-10 text-center text-slate-500">
            Nenhuma pessoa encontrada com esses critérios.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-sm">
                <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    {COLUNAS.map(({ rotulo, ordem }) => {
                      if (!ordem) {
                        return (
                          <th key={rotulo} scope="col" className="px-4 py-2 font-medium">
                            {rotulo}
                          </th>
                        );
                      }
                      const crescente = estado.ordem === ordem;
                      const decrescente = estado.ordem === inverter(ordem);
                      return (
                        <th
                          key={rotulo}
                          scope="col"
                          aria-sort={
                            crescente ? "ascending" : decrescente ? "descending" : "none"
                          }
                          className="px-4 py-2 font-medium"
                        >
                          <button
                            type="button"
                            onClick={() => estado.definirOrdem(crescente ? inverter(ordem) : ordem)}
                            className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-teal-800"
                          >
                            {rotulo}
                            <span aria-hidden="true" className="w-3 text-teal-700">
                              {crescente ? "▲" : decrescente ? "▼" : ""}
                            </span>
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lista.map((p) => (
                    <Linha key={p.id_pessoa} pessoa={p} destino={destino(p)} />
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacao pagina={estado.pagina} total={total} aoMudar={estado.definirPagina} />
          </>
        )}
      </section>
    </div>
  );
}
