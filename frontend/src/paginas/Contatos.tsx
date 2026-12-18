/**
 * Árvore de contatos de todos os pacientes, numa lista só.
 *
 * O prontuário mostra a casa de um paciente; esta tela serve à busca ativa da
 * Vigilância, que precisa do recorte transversal — "domiciliares ainda sem teste
 * rápido", "reagentes em monitoramento". Cadastro e edição de vínculo continuam na
 * aba Vigilância do prontuário do paciente índice, onde o contexto da casa está.
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import { listarVinculos } from "../api/recursos";
import { EtiquetaStatus } from "../componentes/EtiquetaStatus";
import { BarraFiltros } from "../componentes/filtros/BarraFiltros";
import { CabecalhoOrdenavel, type Coluna } from "../componentes/filtros/CabecalhoOrdenavel";
import { FILTROS_CONTATO } from "../componentes/filtros/definicoes";
import { Paginacao } from "../componentes/filtros/Paginacao";
import { useFiltrosNaUrl } from "../componentes/filtros/useFiltrosNaUrl";
import { contar, formatarData } from "../formato";
import {
  RotuloDesfechoConduta,
  RotuloGrauParentesco,
  RotuloResultadoTesteRapido,
  RotuloTipoContato,
  type IVinculoContato,
} from "../types";

/** Precisam constar em `ordering_fields` do `PossuiContatoViewSet`. */
const COLUNAS: readonly Coluna[] = [
  { rotulo: "Contato", ordem: "contato__nome_completo" },
  { rotulo: "Situação", ordem: "contato__status_geral" },
  { rotulo: "Paciente índice", ordem: "paciente_indice__nome_completo" },
  { rotulo: "Teste rápido", ordem: "data_teste_rapido" },
  { rotulo: "Conduta", ordem: "desfecho_conduta" },
];

function Linha({ vinculo }: { vinculo: IVinculoContato }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3">
        <Link to={`/pacientes/${vinculo.contato}`} className="font-medium text-teal-800 underline">
          {vinculo.contato_nome}
        </Link>
      </td>
      <td className="px-4 py-3">
        <EtiquetaStatus status={vinculo.contato_status} />
      </td>
      <td className="px-4 py-3 text-slate-600">
        <Link
          to={`/pacientes/${vinculo.paciente_indice}/vigilancia`}
          className="text-teal-800 underline"
        >
          {vinculo.paciente_indice_nome}
        </Link>
        <div className="text-xs text-slate-500">
          {RotuloGrauParentesco[vinculo.grau_parentesco]} ·{" "}
          {RotuloTipoContato[vinculo.tipo_contato]}
        </div>
      </td>
      <td className="px-4 py-3">
        {vinculo.resultado_teste_rapido ? (
          <>
            <span
              className={
                vinculo.resultado_teste_rapido === "REAGENTE"
                  ? "inline-block rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900"
                  : "text-slate-700"
              }
            >
              {RotuloResultadoTesteRapido[vinculo.resultado_teste_rapido]}
            </span>
            <div className="text-xs text-slate-500">{formatarData(vinculo.data_teste_rapido)}</div>
          </>
        ) : (
          <span className="inline-block whitespace-nowrap rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
            Sem teste
          </span>
        )}
      </td>
      <td className="px-4 py-3 text-slate-600">
        {vinculo.desfecho_conduta ? RotuloDesfechoConduta[vinculo.desfecho_conduta] : "—"}
        {vinculo.conduta_outra && <div className="text-xs">{vinculo.conduta_outra}</div>}
      </td>
    </tr>
  );
}

export function Contatos() {
  const estado = useFiltrosNaUrl({
    definicoes: FILTROS_CONTATO,
    ordemPadrao: "contato__nome_completo",
  });

  const vinculos = useQuery({
    queryKey: ["contatos", "todos", estado.parametrosApi],
    queryFn: () => listarVinculos(estado.parametrosApi),
    placeholderData: keepPreviousData,
  });

  const lista = vinculos.data?.results ?? [];
  const total = vinculos.data?.count ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Contatos</h1>
        <p className="text-sm text-slate-500">
          Árvore de contatos de todos os pacientes. Para cadastrar ou editar um vínculo, abra a aba
          Vigilância do paciente índice.
        </p>
      </div>

      <BarraFiltros
        estado={estado}
        placeholder="Buscar pelo nome do contato ou do paciente índice"
      />

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Vínculos</h2>
          <span className="text-xs text-slate-500">
            {vinculos.isFetching && !vinculos.isPending ? "Atualizando… · " : ""}
            {contar(total, "contato")}
          </span>
        </header>

        {vinculos.isPending ? (
          <p className="px-4 py-10 text-center text-slate-500">Carregando…</p>
        ) : vinculos.isError ? (
          <p role="alert" className="px-4 py-10 text-center text-red-800">
            {vinculos.error.message}
          </p>
        ) : lista.length === 0 ? (
          <p className="px-4 py-10 text-center text-slate-500">
            Nenhum contato encontrado com esses critérios.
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
                  {lista.map((v) => (
                    <Linha key={v.id_possui_contato} vinculo={v} />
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
