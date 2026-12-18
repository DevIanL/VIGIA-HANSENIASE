/**
 * Fila da recepção — o que passou pelo balcão.
 *
 * O ambulatório opera em porta aberta no turno da manhã, então o recorte padrão é o
 * dia de hoje (um chip que pode ser removido). Sem ele a lista serve à conferência de
 * produtividade, onde os casos descartados precisam continuar visíveis: eles são
 * parte da conta.
 *
 * Não há botão de excluir, de propósito. A triagem é registro de produtividade do
 * serviço; apagar uma entrada destruiria a estatística que a torna útil. Correções
 * se fazem editando o desfecho.
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { listarTriagens } from "../api/recursos";
import { BarraFiltros } from "../componentes/filtros/BarraFiltros";
import { CabecalhoOrdenavel, type Coluna } from "../componentes/filtros/CabecalhoOrdenavel";
import { FILTROS_TRIAGEM } from "../componentes/filtros/definicoes";
import { Paginacao } from "../componentes/filtros/Paginacao";
import { useFiltrosNaUrl } from "../componentes/filtros/useFiltrosNaUrl";
import { contar, formatarData } from "../formato";
import {
  DesfechoTriagem,
  RotuloDesfechoTriagem,
  RotuloOrigemEncaminhamento,
  type ITriagem,
} from "../types";

const DATA_DE = "data_hora_atendimento__date__gte";
const DATA_ATE = "data_hora_atendimento__date__lte";

function hojeISO(): string {
  // Data local: `toISOString()` devolveria UTC e, à noite, o "hoje" de Brasília
  // já seria o dia seguinte lá.
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

function horaDe(iso: string, comData: boolean): string {
  const data = new Date(iso);
  const hora = data.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return comData ? `${data.toLocaleDateString("pt-BR")} ${hora}` : hora;
}

const COLUNAS: readonly Coluna[] = [
  { rotulo: "Hora", ordem: "data_hora_atendimento" },
  { rotulo: "Pessoa", ordem: "pessoa__nome_completo" },
  { rotulo: "Origem" },
  { rotulo: "Desfecho" },
  { rotulo: "Observações" },
  { rotulo: "Ações", oculto: true, classe: "text-right" },
];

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

function Linha({ triagem, comData }: { triagem: ITriagem; comData: boolean }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-600">
        {horaDe(triagem.data_hora_atendimento, comData)}
      </td>
      <td className="px-4 py-3 font-medium">{triagem.pessoa_nome}</td>
      <td className="px-4 py-3 text-slate-600">
        {RotuloOrigemEncaminhamento[triagem.origem_encaminhamento]}
      </td>
      <td className="px-4 py-3">
        <EtiquetaDesfecho desfecho={triagem.desfecho} />
      </td>
      <td
        className="max-w-xs truncate px-4 py-3 text-slate-500"
        title={triagem.observacoes_iniciais}
      >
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
  const hoje = hojeISO();
  const estado = useFiltrosNaUrl({
    definicoes: FILTROS_TRIAGEM,
    padroes: { [DATA_DE]: hoje, [DATA_ATE]: hoje },
    ordemPadrao: "-data_hora_atendimento",
  });
  const { valores } = estado;

  const triagens = useQuery({
    queryKey: ["triagens", estado.parametrosApi],
    queryFn: () => listarTriagens(estado.parametrosApi),
    placeholderData: keepPreviousData,
  });

  // Contagem no servidor, com os mesmos filtros: somar só a página visível erraria
  // assim que a lista passasse de uma página. Com filtro de desfecho ativo o
  // próprio chip já diz quantos são.
  const filtraDesfecho = Boolean(valores.desfecho__in);
  const descartadas = useQuery({
    queryKey: ["triagens", "descartadas", estado.parametrosApi],
    queryFn: () =>
      listarTriagens({
        ...estado.parametrosApi,
        desfecho__in: DesfechoTriagem.DESCARTADO,
        page: undefined,
      }),
    enabled: !filtraDesfecho,
    placeholderData: keepPreviousData,
  });
  const qtdDescartadas = filtraDesfecho ? 0 : (descartadas.data?.count ?? 0);

  const lista = triagens.data?.results ?? [];
  const total = triagens.data?.count ?? 0;
  const umDia = valores[DATA_DE] !== "" && valores[DATA_DE] === valores[DATA_ATE];
  const algumRecorte = estado.busca.trim() !== "" || Object.values(valores).some(Boolean);

  const subtitulo = umDia
    ? `Entradas de ${formatarData(valores[DATA_DE])}`
    : algumRecorte
      ? "Entradas filtradas"
      : "Todas as entradas";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Cadastro</h1>
          <p className="text-sm text-slate-500">{subtitulo}</p>
        </div>
        <Link
          to="/recepcao/nova"
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Nova entrada
        </Link>
      </div>

      <BarraFiltros
        estado={estado}
        placeholder="Buscar pelo nome da pessoa"
        rotuloPadrao="padrão"
      />

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Atendimentos</h2>
          <span className="text-xs text-slate-500">
            {triagens.isFetching && !triagens.isPending ? "Atualizando… · " : ""}
            {contar(total, "entrada")}
            {qtdDescartadas > 0 &&
              ` · ${qtdDescartadas} descartada${qtdDescartadas > 1 ? "s" : ""}`}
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
            {umDia && valores[DATA_DE] === hoje && !algumRecorteAlemDaData(valores, estado.busca)
              ? "Nenhuma entrada registrada hoje."
              : "Nenhuma entrada com esses critérios."}
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[52rem] text-sm">
                <CabecalhoOrdenavel
                  colunas={COLUNAS}
                  ordem={estado.ordem}
                  aoOrdenar={estado.definirOrdem}
                />
                <tbody className="divide-y divide-slate-100">
                  {lista.map((t) => (
                    <Linha key={t.id_triagem} triagem={t} comData={!umDia} />
                  ))}
                </tbody>
              </table>
            </div>
            <Paginacao pagina={estado.pagina} total={total} aoMudar={estado.definirPagina} />
          </>
        )}
      </section>

      {qtdDescartadas > 0 && (
        <p className="text-sm text-slate-500">
          Os {contar(qtdDescartadas, "caso descartado", "casos descartados")} continuam listados de
          propósito: eles encerram a jornada clínica, mas seguem contando como produtividade do
          serviço.
        </p>
      )}
    </div>
  );
}

function algumRecorteAlemDaData(valores: Record<string, string>, busca: string): boolean {
  return (
    busca.trim() !== "" ||
    Object.entries(valores).some(([p, v]) => v !== "" && p !== DATA_DE && p !== DATA_ATE)
  );
}
