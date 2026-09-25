/**
 * Fila da PQT por criticidade — quem precisa de busca ativa hoje.
 *
 * O paciente que espera há mais tempo aparece primeiro e traz o telefone junto. A
 * situação de cada linha chega pronta de `/api/alertas/pqt/`, que executa o mesmo
 * `levantar_alertas_pqt` que a task do Celery roda de madrugada.
 */

import { Link } from "react-router-dom";

import { contar, formatarData, formatarTelefone } from "../../formato";
import { estiloDaLinha } from "../../severidade";
import {
  RotuloClassificacaoOperacional,
  SituacaoAlerta,
  type IAlertaPQT,
  type IResumoAlertas,
} from "../../types";
import { EtiquetaSituacao } from "../EtiquetaSituacao";

function LinhaAlerta({ alerta }: { alerta: IAlertaPQT }) {
  const atrasado = alerta.dias_de_atraso > 0;
  return (
    <tr className={`${estiloDaLinha(alerta.situacao)} align-top`}>
      <td className="px-4 py-3">
        <Link to={`/pacientes/${alerta.id_pessoa}`} className="font-medium hover:underline">
          {alerta.paciente}
        </Link>
        <div className="text-xs text-slate-500">
          {RotuloClassificacaoOperacional[alerta.classificacao_operacional]}
          {alerta.telefone ? ` · ${formatarTelefone(alerta.telefone)}` : " · sem telefone"}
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

export function FilaPQT({ alertas, resumo }: { alertas: IAlertaPQT[]; resumo: IResumoAlertas }) {
  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Fila da PQT por criticidade</h2>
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
