/**
 * Dashboard de alertas e gestão de filas — a tela principal da equipe.
 *
 * Responde a uma pergunta só, logo na abertura do turno: **quem eu preciso buscar
 * hoje?** Por isso a fila vem ordenada por criticidade (o paciente que espera há
 * mais tempo aparece primeiro) e traz o telefone junto — a busca ativa começa aqui.
 *
 * Nenhuma regra clínica é calculada nesta tela. A situação de cada paciente e os
 * contadores chegam prontos de `/api/alertas/pqt/`, que executa o mesmo
 * `levantar_alertas_pqt` que a task do Celery roda de madrugada.
 */

import { useQuery } from "@tanstack/react-query";

import {
  listarContatosComSintomas,
  listarExamesPendentes,
  obterPainelAlertas,
} from "../api/recursos";
import { EtiquetaSituacao } from "../componentes/EtiquetaSituacao";
import { contar, formatarData } from "../formato";
import { estiloDaLinha } from "../severidade";
import {
  RotuloClassificacaoOperacional,
  SituacaoAlerta,
  type IAlertaPQT,
} from "../types";

function Cartao({
  titulo,
  valor,
  detalhe,
  destaque = "neutro",
}: {
  titulo: string;
  valor: number | string;
  detalhe: string;
  destaque?: "vermelho" | "amarelo" | "neutro";
}) {
  const cores = {
    vermelho: "border-red-200 bg-red-50 text-red-900",
    amarelo: "border-amber-200 bg-amber-50 text-amber-900",
    neutro: "border-slate-200 bg-white text-slate-900",
  } as const;
  return (
    <div className={`rounded-xl border p-4 ${cores[destaque]}`}>
      <div className="text-sm font-medium opacity-80">{titulo}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{valor}</div>
      <div className="mt-1 text-xs opacity-70">{detalhe}</div>
    </div>
  );
}

function LinhaAlerta({ alerta }: { alerta: IAlertaPQT }) {
  const atrasado = alerta.dias_de_atraso > 0;
  return (
    <tr className={`${estiloDaLinha(alerta.situacao)} align-top`}>
      <td className="px-4 py-3">
        <div className="font-medium">{alerta.paciente}</div>
        <div className="text-xs text-slate-500">
          {RotuloClassificacaoOperacional[alerta.classificacao_operacional]}
          {alerta.telefone ? ` · ${alerta.telefone}` : " · sem telefone"}
        </div>
      </td>
      <td className="px-4 py-3">
        <EtiquetaSituacao situacao={alerta.situacao} />
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        <div className="font-semibold">{contar(alerta.dias_desde_ultima_dose, "dia")}</div>
        <div className="text-xs text-slate-500">
          {alerta.houve_dose ? "desde a última dose" : "desde a notificação"}
        </div>
      </td>
      <td className="px-4 py-3 text-right tabular-nums">
        {alerta.doses_tomadas} / {alerta.doses_previstas}
      </td>
      <td className="px-4 py-3 text-right">
        <div className="tabular-nums">{formatarData(alerta.data_prevista_retorno)}</div>
        <div className="text-xs text-slate-500">
          {atrasado ? `${contar(alerta.dias_de_atraso, "dia")} de atraso` : "dentro do prazo"}
        </div>
      </td>
      <td className="px-4 py-3">
        {!alerta.houve_dose && (
          <span className="rounded bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
            nunca compareceu
          </span>
        )}
      </td>
    </tr>
  );
}

export function Dashboard() {
  const painel = useQuery({ queryKey: ["alertas-pqt"], queryFn: obterPainelAlertas });
  const exames = useQuery({ queryKey: ["exames-pendentes"], queryFn: listarExamesPendentes });
  const contatos = useQuery({
    queryKey: ["contatos-sintomaticos"],
    queryFn: listarContatosComSintomas,
  });

  if (painel.isPending) {
    return <p className="text-slate-500">Carregando o painel…</p>;
  }

  if (painel.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        Não foi possível carregar os alertas: {painel.error.message}
      </p>
    );
  }

  const { resumo, alertas, gerado_em } = painel.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Alertas e filas</h1>
          <p className="text-sm text-slate-500">
            Tratamentos ativos em {formatarData(gerado_em)} · amarelo a partir do 21º dia,
            vermelho a partir do 29º
          </p>
        </div>
        <button
          type="button"
          onClick={() => void painel.refetch()}
          disabled={painel.isFetching}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
        >
          {painel.isFetching ? "Atualizando…" : "Atualizar"}
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Cartao
          titulo="Faltaram"
          valor={resumo.vermelho}
          detalhe="29 dias ou mais sem dose"
          destaque="vermelho"
        />
        <Cartao
          titulo="Retorno próximo"
          valor={resumo.amarelo}
          detalhe="entre o 21º e o 28º dia"
          destaque="amarelo"
        />
        <Cartao titulo="Em dia" valor={resumo.em_dia} detalhe="dentro da janela de 28 dias" />
        <Cartao
          titulo="Exames pendentes"
          valor={exames.data?.count ?? "…"}
          detalhe="solicitados e ainda sem laudo"
        />
        <Cartao
          titulo="Contatos com sintomas"
          valor={contatos.data?.count ?? "…"}
          detalhe="devem voltar para a triagem"
        />
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Fila por criticidade</h2>
          <span className="text-xs text-slate-500">
            {contar(resumo.total, "tratamento ativo", "tratamentos ativos")}
          </span>
        </header>

        {alertas.length === 0 ? (
          <p className="px-4 py-10 text-center text-slate-500">
            Nenhum tratamento ativo no momento.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[56rem] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Paciente
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    Situação
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    Espera
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    Doses
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">
                    Retorno previsto
                  </th>
                  <th scope="col" className="px-4 py-2 font-medium">
                    <span className="sr-only">Observação</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alertas.map((alerta) => (
                  <LinhaAlerta key={alerta.id_confirmacao} alerta={alerta} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {resumo.vermelho > 0 && (
        <p className="text-sm text-slate-500">
          {contar(resumo.vermelho, "paciente", "pacientes")} em{" "}
          <strong>{SituacaoAlerta.VERMELHO.toLowerCase()}</strong> — a busca ativa começa
          pelo topo da lista.
        </p>
      )}
    </div>
  );
}
