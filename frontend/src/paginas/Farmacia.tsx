/**
 * Farmácia e dispensação protegida.
 *
 * A tela que fecha, dentro do software, o desvio físico descrito no minimundo: a
 * paciente sai da consulta e vai direto à farmácia, pulando a sala da enfermagem. Em
 * uso de talidomida, isso significa levar a cartela para casa sem que ninguém tenha
 * confirmado que ela não está grávida.
 *
 * **O bloqueio aqui é sinalização, não a trava.** A trava está no backend, que recusa
 * o POST da dose. Esta tela existe para que a equipe entenda o porquê e saiba o que
 * falta — um bloqueio sem explicação vira só um obstáculo a contornar.
 *
 * `/farmacia` escolhe o paciente pela tabela com filtros (abre em "Em tratamento");
 * `/farmacia/:id` é a dispensação dele — recarregar a página mantém o paciente aberto.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ErroApi } from "../api/cliente";
import {
  consultarDispensacao,
  listarConfirmacoes,
  listarDoses,
  listarDispensacoesReacao,
  listarReacoes,
  listarValidacoesPlanejamento,
  obterPessoa,
  registrarDose,
  registrarDispensacaoReacao,
  registrarValidacaoPlanejamento,
} from "../api/recursos";
import { Bloco, Campo, Marcacao, Selecao } from "../componentes/campos";
import { TabelaPessoas } from "../componentes/TabelaPessoas";
import { contar, formatarData, formatarPeso, formatarTelefone } from "../formato";
import {
  DosesPrevistas,
  ResultadoBetaHcg,
  RotuloEsquemaTerapeutico,
  RotuloResultadoBetaHcg,
  RotuloMedicacao,
  RotuloTipoReacao,
  opcoes,
  type IConfirmacaoDiagnostico,
  type IDecisaoDispensacao,
  type IReacaoHansenica,
} from "../types";

function mesCorrente(): string {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
}

function hojeISO(): string {
  const a = new Date();
  return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`;
}

/* --------------------------------------------------- Semáforo da dispensação */

function PainelDecisao({ decisao }: { decisao: IDecisaoDispensacao }) {
  if (!decisao.aplica_regra) {
    return (
      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-slate-500 px-2.5 py-1 text-xs font-semibold text-white">
            ■ Dispensação comum
          </span>
          <span className="text-sm text-slate-600">{decisao.motivo}</span>
        </div>
      </section>
    );
  }

  if (decisao.liberado) {
    return (
      <section className="rounded-xl border border-teal-300 bg-teal-50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white">
            ✓ Liberado
          </span>
          <span className="text-sm text-teal-900">{decisao.motivo}</span>
        </div>
        <p className="mt-2 text-xs text-teal-900">
          Em uso de {decisao.medicacoes_teratogenicas.join(", ")} — a validação de planejamento
          familiar precisa ser refeita todo mês.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-xl border-2 border-red-400 bg-red-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">
          ▲ Dispensação bloqueada
        </span>
        <span className="text-sm font-medium text-red-900">{decisao.motivo}</span>
      </div>
      <p className="mt-2 text-sm text-red-900">
        Paciente de {decisao.idade} anos em uso de{" "}
        <strong>{decisao.medicacoes_teratogenicas.join(", ")}</strong>, medicação teratogênica.
      </p>
      <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-red-900">
        {decisao.pendencias.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p className="mt-3 rounded-md bg-white/70 px-3 py-2 text-xs text-red-900">
        A entrega só é registrada depois que a <strong>enfermagem</strong> lançar a validação do
        mês. O sistema recusa a gravação enquanto isso não acontecer — não há como contornar pela
        tela.
      </p>
    </section>
  );
}

/* ---------------------------------------------- Registro da enfermagem */

function PainelEnfermagem({ pessoa, mes }: { pessoa: string; mes: string }) {
  const cliente = useQueryClient();
  const [beta, setBeta] = useState<ResultadoBetaHcg | "">("");
  const [dataBeta, setDataBeta] = useState(hojeISO());
  const [aplicou, setAplicou] = useState(false);
  const [metodo, setMetodo] = useState("Injetável trimestral");
  const [falha, setFalha] = useState<string | null>(null);

  const validacoes = useQuery({
    queryKey: ["validacoes", pessoa],
    queryFn: () => listarValidacoesPlanejamento(pessoa),
  });

  const gravar = useMutation({
    mutationFn: () =>
      registrarValidacaoPlanejamento({
        pessoa,
        mes_referencia: `${mes}-01`,
        data_beta_hcg: beta === "" ? null : dataBeta,
        resultado_beta_hcg: beta,
        data_anticoncepcional: aplicou ? hojeISO() : null,
        metodo_anticoncepcional: aplicou ? metodo : "",
        observacoes: "",
        profissional_responsavel: null,
      }),
    onSuccess: async () => {
      setFalha(null);
      await cliente.invalidateQueries();
    },
    onError: (e) =>
      setFalha(e instanceof ErroApi ? e.message : "Não foi possível gravar a validação."),
  });

  const doMes = validacoes.data?.results.find((v) => v.mes_referencia === `${mes}-01`);

  return (
    <section className="rounded-xl border border-sky-200 bg-sky-50/60 p-4">
      <h2 className="font-semibold text-sky-900">Registro da enfermagem</h2>
      <p className="mb-3 text-xs text-sky-900">
        Validação mensal de planejamento familiar. É o que libera a farmácia.
      </p>

      {doMes ? (
        <div className="rounded-md border border-sky-200 bg-white px-3 py-2 text-sm">
          <p>
            <strong>{formatarData(doMes.mes_referencia)}</strong> — Beta hCG:{" "}
            {doMes.resultado_beta_hcg
              ? RotuloResultadoBetaHcg[doMes.resultado_beta_hcg]
              : "não informado"}{" "}
            · anticoncepcional:{" "}
            {doMes.data_anticoncepcional
              ? `aplicado em ${formatarData(doMes.data_anticoncepcional)}`
              : "não aplicado"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {doMes.libera_dispensacao ? "Libera a dispensação." : "Ainda não libera."}
            {doMes.profissional_nome && ` Registrado por ${doMes.profissional_nome}.`}
          </p>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            gravar.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid gap-4 sm:grid-cols-6">
            <Selecao
              id="beta_hcg"
              rotulo="Resultado do Beta hCG"
              required
              larguraClasse="sm:col-span-3"
              value={beta}
              onChange={(e) => setBeta(e.target.value as ResultadoBetaHcg | "")}
            >
              <option value="">Selecione…</option>
              {opcoes(RotuloResultadoBetaHcg).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Campo
              id="data_beta"
              rotulo="Data do exame"
              type="date"
              larguraClasse="sm:col-span-3"
              value={dataBeta}
              onChange={(e) => setDataBeta(e.target.value)}
            />
            <div className="sm:col-span-3">
              <Marcacao
                id="aplicou_anticoncepcional"
                rotulo="Anticoncepcional injetável aplicado hoje"
                checked={aplicou}
                onChange={(e) => setAplicou(e.target.checked)}
              />
            </div>
            {aplicou && (
              <Campo
                id="metodo"
                rotulo="Método"
                larguraClasse="sm:col-span-3"
                value={metodo}
                onChange={(e) => setMetodo(e.target.value)}
              />
            )}
          </div>
          {falha !== null && (
            <p role="alert" className="text-sm text-red-800">
              {falha}
            </p>
          )}
          <button
            type="submit"
            disabled={gravar.isPending}
            className="rounded-md bg-sky-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-sky-800 disabled:opacity-50"
          >
            {gravar.isPending ? "Gravando…" : "Registrar validação do mês"}
          </button>
        </form>
      )}
    </section>
  );
}

/* ------------------------------------------------------- Entrega da cartela */

function PainelDose({
  confirmacao,
  bloqueado,
}: {
  confirmacao: IConfirmacaoDiagnostico;
  bloqueado: boolean;
}) {
  const cliente = useQueryClient();
  const doses = useQuery({
    queryKey: ["doses", confirmacao.id_confirmacao],
    queryFn: () => listarDoses(confirmacao.id_confirmacao),
  });

  const previstas = DosesPrevistas[confirmacao.esquema_terapeutico];
  const tomadas = doses.data?.results ?? [];
  const proxima = Math.min(tomadas.length + 1, previstas);

  const [supervisionada, setSupervisionada] = useState(true);
  const [domiciliares, setDomiciliares] = useState(27);
  const [peso, setPeso] = useState("");
  const [cartela, setCartela] = useState("");
  const [reacao, setReacao] = useState(false);
  const [falha, setFalha] = useState<string[] | null>(null);

  const entregar = useMutation({
    mutationFn: () =>
      registrarDose({
        confirmacao: confirmacao.id_confirmacao,
        data_visita: hojeISO(),
        numero_dose: proxima,
        peso_atual: peso === "" ? null : peso,
        tipo_cartela: cartela,
        dose_supervisionada_tomada: supervisionada,
        doses_domiciliares_entregues: domiciliares,
        presenca_reacao_adversa: reacao,
        conduta_medica: "",
      }),
    onSuccess: async () => {
      setFalha(null);
      await cliente.invalidateQueries();
    },
    onError: (e) => {
      if (e instanceof ErroApi) {
        const corpo = e.corpo as Record<string, unknown> | null;
        const bloqueio = corpo?.["bloqueio_planejamento_familiar"];
        const pendencias = corpo?.["pendencias"];
        setFalha([
          typeof bloqueio === "string" ? bloqueio : e.message,
          ...(Array.isArray(pendencias) ? (pendencias as string[]) : []),
        ]);
      } else {
        setFalha(["Não foi possível registrar a entrega."]);
      }
    },
  });

  return (
    <div className="space-y-4">
      <Bloco
        titulo="Entrega da cartela"
        descricao={`${RotuloEsquemaTerapeutico[confirmacao.esquema_terapeutico]} · dose ${proxima} de ${previstas}`}
      >
        <div className="sm:col-span-3">
          <Marcacao
            id="dose_supervisionada"
            rotulo="Dose supervisionada tomada na unidade"
            dica="A primeira dose do mês é tomada na frente da equipe."
            checked={supervisionada}
            onChange={(e) => setSupervisionada(e.target.checked)}
          />
        </div>
        <Campo
          id="doses_domiciliares"
          rotulo="Doses domiciliares entregues"
          type="number"
          min={0}
          larguraClasse="sm:col-span-3"
          dica="O restante da cartela, levado para casa."
          value={domiciliares}
          onChange={(e) => setDomiciliares(Number(e.target.value))}
        />
        <Campo
          id="peso_atual"
          rotulo="Peso (kg)"
          type="number"
          step="0.01"
          larguraClasse="sm:col-span-3"
          value={peso}
          onChange={(e) => setPeso(e.target.value)}
        />
        <Campo
          id="tipo_cartela"
          rotulo="Tipo de cartela"
          larguraClasse="sm:col-span-3"
          value={cartela}
          onChange={(e) => setCartela(e.target.value)}
        />
        <div className="sm:col-span-6">
          <Marcacao
            id="reacao_adversa"
            rotulo="Houve reação adversa desde a última dose"
            checked={reacao}
            onChange={(e) => setReacao(e.target.checked)}
          />
        </div>
      </Bloco>

      {falha !== null && (
        <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-4 py-3">
          <p className="text-sm font-semibold text-red-900">{falha[0]}</p>
          {falha.length > 1 && (
            <ul className="mt-1 list-inside list-disc text-sm text-red-900">
              {falha.slice(1).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => entregar.mutate()}
        disabled={bloqueado || entregar.isPending || tomadas.length >= previstas}
        className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {tomadas.length >= previstas
          ? "Esquema completo"
          : entregar.isPending
            ? "Registrando…"
            : bloqueado
              ? "Bloqueado pela enfermagem"
              : `Registrar dose ${proxima}`}
      </button>

      {tomadas.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <header className="border-b border-slate-200 px-4 py-2 text-sm font-semibold">
            Histórico de doses ({contar(tomadas.length, "dose")} de {previstas})
          </header>
          <ul className="divide-y divide-slate-100 text-sm">
            {tomadas.map((d) => (
              <li key={d.id_registro_dose} className="flex flex-wrap gap-x-4 px-4 py-2">
                <span className="font-medium tabular-nums">Dose {d.numero_dose}</span>
                <span className="text-slate-600">{formatarData(d.data_visita)}</span>
                <span className="text-slate-500">
                  {d.dose_supervisionada_tomada ? "supervisionada ✓" : "supervisionada ✗"}
                  {" · "}
                  {d.doses_domiciliares_entregues} domiciliares
                </span>
                {d.peso_atual && (
                  <span className="text-slate-500">{formatarPeso(d.peso_atual)}</span>
                )}
                {d.presenca_reacao_adversa && <span className="text-red-700">reação adversa</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Página */

function PainelReacoes({
  pessoa,
  reacoes,
  bloqueado,
}: {
  pessoa: string;
  reacoes: IReacaoHansenica[];
  bloqueado: boolean;
}) {
  const cliente = useQueryClient();
  const [reacao, setReacao] = useState("");
  const [quantidade, setQuantidade] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const dispensacoes = useQuery({
    queryKey: ["dispensacoes-reacao", pessoa],
    queryFn: () => listarDispensacoesReacao(pessoa),
  });
  const ativas = reacoes.filter((r) => r.esta_ativa);
  const escolhida = ativas.find((r) => r.id_reacao === reacao);
  const gravar = useMutation({
    mutationFn: () =>
      registrarDispensacaoReacao({
        reacao,
        quantidade: Number(quantidade),
        data_dispensacao: hojeISO(),
        observacoes,
      }),
    onSuccess: async () => {
      setQuantidade("");
      setObservacoes("");
      await cliente.invalidateQueries({
        queryKey: ["dispensacoes-reacao", pessoa],
      });
    },
  });
  if (reacoes.length === 0 && !dispensacoes.data?.results.length) return null;
  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="font-semibold">Medicação para reações hansênicas</h2>
      {ativas.map((r) => (
        <p key={r.id_reacao} className="text-sm">
          <strong>{RotuloTipoReacao[r.tipo_reacao]}</strong> ·{" "}
          {r.medicacao_outra ||
            (r.medicacao ? RotuloMedicacao[r.medicacao] : "Medicação não informada")}{" "}
          · desde {formatarData(r.data_inicio)}
        </p>
      ))}
      {ativas.length > 0 && (
        <form
          className="grid gap-3 sm:grid-cols-6"
          onSubmit={(e) => {
            e.preventDefault();
            gravar.mutate();
          }}
        >
          <Selecao
            id="dispensacao-reacao"
            rotulo="Reação e medicação"
            required
            larguraClasse="sm:col-span-3"
            value={reacao}
            onChange={(e) => setReacao(e.target.value)}
          >
            <option value="">Selecione…</option>
            {ativas
              .filter((r) => r.medicacao && (r.medicacao !== "OUTRA" || r.medicacao_outra))
              .map((r) => (
                <option key={r.id_reacao} value={r.id_reacao}>
                  {RotuloTipoReacao[r.tipo_reacao]} —{" "}
                  {r.medicacao_outra ||
                    RotuloMedicacao[r.medicacao as keyof typeof RotuloMedicacao]}
                </option>
              ))}
          </Selecao>
          <Campo
            id="quantidade-medicacao"
            rotulo="Quantidade (unidades)"
            type="number"
            min={1}
            step={1}
            required
            larguraClasse="sm:col-span-3"
            value={quantidade}
            onChange={(e) => setQuantidade(e.target.value)}
          />
          <Campo
            id="observacoes-dispensacao"
            rotulo="Observações"
            larguraClasse="sm:col-span-6"
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
          <button
            type="submit"
            disabled={bloqueado || !escolhida || !quantidade || gravar.isPending}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 sm:col-span-3"
          >
            Registrar dispensação
          </button>
        </form>
      )}
      {gravar.isError && (
        <p role="alert" className="text-sm text-red-800">
          {gravar.error.message}
        </p>
      )}
      {dispensacoes.isError && (
        <p role="alert" className="text-sm text-red-800">
          {dispensacoes.error.message}
        </p>
      )}
      {(dispensacoes.data?.results ?? []).map((d) => (
        <div key={d.id_dispensacao} className="border-t border-slate-100 pt-2 text-sm">
          {formatarData(d.data_dispensacao)} · {d.medicacao_outra || RotuloMedicacao[d.medicacao]} ·{" "}
          {d.quantidade} unidades {d.observacoes && `· ${d.observacoes}`}
        </div>
      ))}
    </section>
  );
}

function Cabecalho() {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Farmácia</h1>
      <p className="text-sm text-slate-500">
        Dispensação da PQT e das medicações para reações hansênicas.
      </p>
    </div>
  );
}

/** `/farmacia`: escolher o paciente. */
export function Farmacia() {
  return (
    <div className="space-y-6">
      <Cabecalho />
      <TabelaPessoas destino={(p) => `/farmacia/${p.id_pessoa}`} farmaciaAtiva />
    </div>
  );
}

/** `/farmacia/:id`: liberação e registro da dose de um paciente. */
export function FarmaciaPaciente() {
  const { id = "" } = useParams();
  const mes = mesCorrente();

  const pessoa = useQuery({
    queryKey: ["pessoa", id],
    queryFn: () => obterPessoa(id),
    enabled: id !== "",
  });

  const decisao = useQuery({
    queryKey: ["dispensacao", id, mes],
    queryFn: () => consultarDispensacao(id, mes),
    enabled: id !== "",
  });

  const fichas = useQuery({
    queryKey: ["confirmacoes", id],
    queryFn: () => listarConfirmacoes(id),
    enabled: id !== "",
  });

  const emTratamento = fichas.data?.results.find((c) => c.esta_ativo) ?? null;
  const reacoes = useQuery({
    queryKey: ["reacoes", id],
    queryFn: () => listarReacoes(id),
    enabled: id !== "",
  });
  const paciente = pessoa.data;

  return (
    <div className="space-y-6">
      <Cabecalho />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        {pessoa.isPending ? (
          <span className="text-slate-500">Carregando paciente…</span>
        ) : pessoa.isError ? (
          <span role="alert" className="text-red-800">
            {pessoa.error.message}
          </span>
        ) : (
          paciente && (
            <div>
              <div className="font-semibold">{paciente.nome_completo}</div>
              <div className="text-xs text-slate-500">
                {paciente.idade} anos · {paciente.unidade_nome} ·{" "}
                {paciente.telefone ? formatarTelefone(paciente.telefone) : "sem telefone"}
              </div>
            </div>
          )
        )}
        <Link to="/farmacia" className="text-sm font-medium text-teal-700 underline">
          Trocar paciente
        </Link>
        <Link
          to={`/pacientes/${id}/vigilancia`}
          className="text-sm font-medium text-teal-700 underline"
        >
          Prontuário e reações
        </Link>
      </div>

      {decisao.isPending ? (
        <p className="text-slate-500">Consultando a liberação…</p>
      ) : decisao.isError ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
          {decisao.error.message}
        </p>
      ) : (
        <>
          <PainelDecisao decisao={decisao.data} />

          {decisao.data.aplica_regra && <PainelEnfermagem pessoa={id} mes={mes} />}

          {emTratamento === null ? (
            <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-slate-500">
              Nenhum tratamento de PQT em curso. Confira as reações e medicações abaixo.
            </p>
          ) : (
            <PainelDose confirmacao={emTratamento} bloqueado={!decisao.data.liberado} />
          )}
          {reacoes.isError ? (
            <p role="alert" className="text-red-800">
              {reacoes.error.message}
            </p>
          ) : (
            <PainelReacoes
              pessoa={id}
              reacoes={reacoes.data?.results ?? []}
              bloqueado={!decisao.data.liberado}
            />
          )}
        </>
      )}
    </div>
  );
}
