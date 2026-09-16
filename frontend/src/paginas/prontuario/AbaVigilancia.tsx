/**
 * Vigilância de longo prazo: árvore de contatos, reações e controle quinquenal.
 *
 * As três coisas que sobrevivem ao fim do tratamento. O paciente recebe alta, mas o
 * serviço continua responsável pela casa dele por um ano e por ele próprio por cinco.
 *
 * A regra mais delicada está na árvore: **teste rápido reagente não faz paciente.**
 * Ele coloca o contato em vigilância preventiva; só o sintoma clínico o devolve à
 * triagem. A tela diz isso em voz alta porque é uma confusão fácil de cometer no
 * balcão, e o backend a aplica de qualquer forma.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import {
  atualizarVinculoContato,
  criarVinculoContato,
  listarAcompanhamentosPosAlta,
  listarConfirmacoes,
  listarContatos,
  listarMonitoramentos,
  listarReacoes,
  registrarAcompanhamentoPosAlta,
  registrarMonitoramento,
  registrarReacao,
} from "../../api/recursos";
import { BuscaPessoa } from "../../componentes/BuscaPessoa";
import { Bloco, Campo, Marcacao, Selecao } from "../../componentes/campos";
import { contar, formatarData } from "../../formato";
import {
  DesfechoConduta,
  GrauParentesco,
  Medicacao,
  MesAcompanhamento,
  ResultadoBaciloscopia,
  ResultadoTesteRapido,
  RotuloClassificacaoReacao,
  RotuloDesfechoConduta,
  RotuloGrauParentesco,
  RotuloMedicacao,
  RotuloResultadoBaciloscopia,
  RotuloResultadoTesteRapido,
  RotuloTipoContato,
  RotuloTipoReacao,
  TipoContato,
  TipoReacao,
  opcoes,
  type IVinculoContato,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

function hojeISO(): string {
  const a = new Date();
  return `${a.getFullYear()}-${String(a.getMonth() + 1).padStart(2, "0")}-${String(a.getDate()).padStart(2, "0")}`;
}

/* ------------------------------------------------------ Árvore de contatos */

function Monitoramentos({ pessoa }: { pessoa: string }) {
  const cliente = useQueryClient();
  const [mes, setMes] = useState<MesAcompanhamento>(MesAcompanhamento.MES_3);
  const [sintomas, setSintomas] = useState(false);
  const [conduta, setConduta] = useState("");

  const lista = useQuery({
    queryKey: ["monitoramentos", pessoa],
    queryFn: () => listarMonitoramentos(pessoa),
  });

  const gravar = useMutation({
    mutationFn: () =>
      registrarMonitoramento({
        pessoa,
        data_avaliacao: hojeISO(),
        mes_acompanhamento: mes,
        apresentou_sintomas: sintomas,
        conduta,
      }),
    onSuccess: async () => {
      setConduta("");
      setSintomas(false);
      await cliente.invalidateQueries();
    },
  });

  return (
    <div className="space-y-3 rounded-lg bg-slate-50 p-3">
      <h4 className="text-sm font-semibold text-slate-700">Monitoramento preventivo</h4>

      {(lista.data?.results ?? []).map((m) => (
        <p key={m.id_monitoramento} className="text-sm">
          <span className="font-medium">{m.mes_acompanhamento} meses</span> ·{" "}
          {formatarData(m.data_avaliacao)} ·{" "}
          {m.apresentou_sintomas ? (
            <span className="font-semibold text-red-700">com sintomas</span>
          ) : (
            "sem sintomas"
          )}
          {m.conduta && <span className="block text-xs text-slate-500">{m.conduta}</span>}
        </p>
      ))}

      <div className="grid gap-3 sm:grid-cols-6">
        <Selecao
          id={`mes-${pessoa}`}
          rotulo="Mês de retorno"
          larguraClasse="sm:col-span-2"
          value={mes}
          onChange={(e) => setMes(Number(e.target.value) as MesAcompanhamento)}
        >
          {[3, 6, 12].map((m) => (
            <option key={m} value={m}>
              {m} meses
            </option>
          ))}
        </Selecao>
        <Campo
          id={`conduta-${pessoa}`}
          rotulo="Conduta"
          larguraClasse="sm:col-span-4"
          value={conduta}
          onChange={(e) => setConduta(e.target.value)}
        />
        <div className="sm:col-span-6">
          <Marcacao
            id={`sintomas-${pessoa}`}
            rotulo="Apresentou sintomas"
            dica="É o único gatilho que devolve o contato à triagem como suspeito."
            checked={sintomas}
            onChange={(e) => setSintomas(e.target.checked)}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={() => gravar.mutate()}
        disabled={gravar.isPending}
        className="rounded-md border border-teal-600 px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50 disabled:opacity-50"
      >
        {gravar.isPending ? "Gravando…" : "Registrar avaliação"}
      </button>
    </div>
  );
}

function CartaoContato({ vinculo }: { vinculo: IVinculoContato }) {
  const cliente = useQueryClient();
  const [aberto, setAberto] = useState(false);

  const atualizar = useMutation({
    mutationFn: (dados: Partial<IVinculoContato>) =>
      atualizarVinculoContato(vinculo.id_possui_contato, dados),
    onSuccess: () => cliente.invalidateQueries(),
  });

  const reagente = vinculo.resultado_teste_rapido === ResultadoTesteRapido.REAGENTE;

  return (
    <li className={`rounded-lg border p-3 ${reagente ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-white"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <Link
            to={`/pacientes/${vinculo.contato}`}
            className="font-medium text-teal-800 underline"
          >
            {vinculo.contato_nome}
          </Link>
          <span className="ml-2 text-xs text-slate-500">
            {RotuloGrauParentesco[vinculo.grau_parentesco]} ·{" "}
            {RotuloTipoContato[vinculo.tipo_contato]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          className="text-sm text-teal-700 underline"
        >
          {aberto ? "Fechar" : "Abrir"}
        </button>
      </div>

      <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
        <span>
          Teste rápido:{" "}
          {vinculo.resultado_teste_rapido
            ? RotuloResultadoTesteRapido[vinculo.resultado_teste_rapido]
            : "não realizado"}
        </span>
        {vinculo.data_teste_rapido && <span>{formatarData(vinculo.data_teste_rapido)}</span>}
        <span>
          Conduta:{" "}
          {vinculo.desfecho_conduta
            ? RotuloDesfechoConduta[vinculo.desfecho_conduta]
            : "—"}
        </span>
      </div>

      {aberto && (
        <div className="mt-3 space-y-3 border-t border-slate-200 pt-3">
          <div className="grid gap-3 sm:grid-cols-6">
            <Selecao
              id={`tr-${vinculo.id_possui_contato}`}
              rotulo="Resultado do teste rápido"
              larguraClasse="sm:col-span-3"
              value={vinculo.resultado_teste_rapido}
              onChange={(e) =>
                atualizar.mutate({
                  resultado_teste_rapido: e.target.value as ResultadoTesteRapido | "",
                  data_teste_rapido: e.target.value ? hojeISO() : null,
                })
              }
            >
              <option value="">Não realizado</option>
              {opcoes(RotuloResultadoTesteRapido).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Selecao
              id={`dc-${vinculo.id_possui_contato}`}
              rotulo="Conduta"
              larguraClasse="sm:col-span-3"
              value={vinculo.desfecho_conduta}
              onChange={(e) =>
                atualizar.mutate({
                  desfecho_conduta: e.target.value as DesfechoConduta | "",
                })
              }
            >
              <option value="">—</option>
              {opcoes(RotuloDesfechoConduta).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
          </div>

          {reagente && (
            <p className="rounded-md bg-amber-100 px-3 py-2 text-xs text-amber-900">
              Teste reagente coloca este contato em <strong>monitoramento
              preventivo</strong>. Ele só vira paciente ativo se apresentar sintoma
              clínico — registre as avaliações abaixo.
            </p>
          )}

          <Monitoramentos pessoa={vinculo.contato} />
        </div>
      )}
    </li>
  );
}

function SecaoContatos({ paciente }: { paciente: string }) {
  const cliente = useQueryClient();
  const [novo, setNovo] = useState(false);
  const [parentesco, setParentesco] = useState<GrauParentesco>(GrauParentesco.CONJUGE);
  const [tipo, setTipo] = useState<TipoContato>(TipoContato.DOMICILIAR);

  const contatos = useQuery({
    queryKey: ["contatos", paciente],
    queryFn: () => listarContatos(paciente),
  });

  const vincular = useMutation({
    mutationFn: (contato: string) =>
      criarVinculoContato({
        paciente_indice: paciente,
        contato,
        grau_parentesco: parentesco,
        tipo_contato: tipo,
        data_teste_rapido: null,
        resultado_teste_rapido: "",
        desfecho_conduta: "",
      }),
    onSuccess: async () => {
      setNovo(false);
      await cliente.invalidateQueries();
    },
  });

  const lista = contatos.data?.results ?? [];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Árvore de contatos</h3>
        <span className="text-xs text-slate-500">
          {contar(lista.length, "contato")} mapeado{lista.length === 1 ? "" : "s"}
        </span>
      </div>

      {lista.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          Nenhum coabitante mapeado ainda.
        </p>
      ) : (
        <ul className="space-y-2">
          {lista.map((v) => (
            <CartaoContato key={v.id_possui_contato} vinculo={v} />
          ))}
        </ul>
      )}

      {novo ? (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-6">
            <Selecao
              id="parentesco"
              rotulo="Grau de parentesco"
              larguraClasse="sm:col-span-3"
              value={parentesco}
              onChange={(e) => setParentesco(e.target.value as GrauParentesco)}
            >
              {opcoes(RotuloGrauParentesco).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Selecao
              id="tipo_contato"
              rotulo="Tipo de contato"
              larguraClasse="sm:col-span-3"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoContato)}
            >
              {opcoes(RotuloTipoContato).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
          </div>
          <BuscaPessoa aoSelecionar={(p) => vincular.mutate(p.id_pessoa)} />
          <p className="text-xs text-slate-500">
            O contato precisa ter cadastro. Se ainda não tiver, registre-o primeiro na
            Recepção.
          </p>
          <button
            type="button"
            onClick={() => setNovo(false)}
            className="text-sm text-slate-600 underline"
          >
            Cancelar
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNovo(true)}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Mapear contato
        </button>
      )}
    </section>
  );
}

/* --------------------------------------------------------------- Reações */

function SecaoReacoes({ paciente }: { paciente: string }) {
  const cliente = useQueryClient();
  const [tipo, setTipo] = useState<TipoReacao>(TipoReacao.TIPO_1);
  const [medicacao, setMedicacao] = useState<Medicacao | "">("");
  const [inicio, setInicio] = useState(hojeISO());

  const reacoes = useQuery({
    queryKey: ["reacoes", paciente],
    queryFn: () => listarReacoes(paciente),
  });

  const gravar = useMutation({
    mutationFn: () =>
      registrarReacao({
        pessoa: paciente,
        tipo_reacao: tipo,
        data_inicio: inicio,
        data_fim: null,
        medicacao,
        conduta: "",
        confirmacao: null,
      }),
    onSuccess: () => cliente.invalidateQueries(),
  });

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Reações hansênicas</h3>
      <p className="text-xs text-slate-500">
        Tratamento paralelo à PQT. A classificação entre <strong>reação</strong> e{" "}
        <strong>recidiva</strong> é calculada pela distância até a última cura — até 5
        anos é reação; depois, recidiva, que exige notificação SINAN nova.
      </p>

      <ul className="space-y-2">
        {(reacoes.data?.results ?? []).map((r) => (
          <li
            key={r.id_reacao}
            className={`rounded-lg border p-3 text-sm ${r.usa_medicamento_teratogenico ? "border-red-300 bg-red-50/60" : "border-slate-200 bg-white"}`}
          >
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-medium">{RotuloTipoReacao[r.tipo_reacao]}</span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs">
                {RotuloClassificacaoReacao[r.classificacao]}
              </span>
              {r.esta_ativa && (
                <span className="rounded-full bg-teal-700 px-2 py-0.5 text-xs text-white">
                  em curso
                </span>
              )}
            </div>
            <div className="mt-1 text-xs text-slate-600">
              Início {formatarData(r.data_inicio)}
              {r.data_fim && ` · fim ${formatarData(r.data_fim)}`}
              {r.medicacao && ` · ${RotuloMedicacao[r.medicacao]}`}
            </div>
            {r.usa_medicamento_teratogenico && r.esta_ativa && (
              <p className="mt-2 text-xs font-medium text-red-900">
                Medicação teratogênica em uso — a farmácia exige a validação mensal de
                planejamento familiar.
              </p>
            )}
          </li>
        ))}
      </ul>

      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-6">
        <Selecao
          id="tipo_reacao"
          rotulo="Tipo de reação"
          larguraClasse="sm:col-span-2"
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoReacao)}
        >
          {opcoes(RotuloTipoReacao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="medicacao"
          rotulo="Medicação"
          larguraClasse="sm:col-span-2"
          value={medicacao}
          onChange={(e) => setMedicacao(e.target.value as Medicacao | "")}
        >
          <option value="">Não informada</option>
          {opcoes(RotuloMedicacao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Campo
          id="data_inicio_reacao"
          rotulo="Início"
          type="date"
          larguraClasse="sm:col-span-2"
          value={inicio}
          onChange={(e) => setInicio(e.target.value)}
        />
        <div className="sm:col-span-6">
          <button
            type="button"
            onClick={() => gravar.mutate()}
            disabled={gravar.isPending}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
          >
            {gravar.isPending ? "Gravando…" : "Registrar reação"}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------- Controle quinquenal */

function SecaoPosAlta({ paciente }: { paciente: string }) {
  const cliente = useQueryClient();
  const [ano, setAno] = useState(1);
  const [baciloscopia, setBaciloscopia] = useState<ResultadoBaciloscopia | "">("");
  const [conduta, setConduta] = useState("");

  const fichas = useQuery({
    queryKey: ["confirmacoes", paciente],
    queryFn: () => listarConfirmacoes(paciente),
  });
  const curada = fichas.data?.results.find(
    (c) => c.data_alta !== null && c.tipo_alta === "CURA",
  );

  const acompanhamentos = useQuery({
    queryKey: ["pos-alta", curada?.id_confirmacao],
    queryFn: () => listarAcompanhamentosPosAlta(curada!.id_confirmacao),
    enabled: curada !== undefined,
  });

  const gravar = useMutation({
    mutationFn: () =>
      registrarAcompanhamentoPosAlta({
        confirmacao: curada!.id_confirmacao,
        ano_acompanhamento: ano as 1 | 2 | 3 | 4 | 5,
        data_avaliacao: hojeISO(),
        resultado_baciloscopia: baciloscopia,
        suspeita_falencia: baciloscopia === ResultadoBaciloscopia.POSITIVA,
        conduta,
      }),
    onSuccess: async () => {
      setConduta("");
      await cliente.invalidateQueries();
    },
  });

  if (curada === undefined) {
    return (
      <section className="space-y-2">
        <h3 className="font-semibold">Controle quinquenal</h3>
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          O acompanhamento de 5 anos começa após uma alta por cura. Nenhuma registrada
          para este paciente.
        </p>
      </section>
    );
  }

  const feitos = acompanhamentos.data?.results ?? [];

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Controle quinquenal</h3>
      <p className="text-xs text-slate-500">
        Alta por cura em {formatarData(curada.data_alta)}. Acompanhamento anual por 5
        anos para detectar falência terapêutica em baciloscopias positivas.
      </p>

      <div className="flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((n) => {
          const feito = feitos.find((a) => a.ano_acompanhamento === n);
          const falencia = feito?.suspeita_falencia === true;
          return (
            <div
              key={n}
              className={`min-w-28 rounded-lg border p-2 text-center text-sm ${
                falencia
                  ? "border-red-400 bg-red-50"
                  : feito
                    ? "border-teal-300 bg-teal-50"
                    : "border-dashed border-slate-300 bg-white"
              }`}
            >
              <div className="font-semibold">Ano {n}</div>
              <div className="text-xs text-slate-600">
                {feito
                  ? (feito.resultado_baciloscopia
                      ? RotuloResultadoBaciloscopia[feito.resultado_baciloscopia]
                      : "sem baciloscopia")
                  : "pendente"}
              </div>
              {falencia && (
                <div className="mt-0.5 text-xs font-semibold text-red-800">
                  suspeita de falência
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Bloco titulo="Registrar acompanhamento anual">
        <Selecao
          id="ano_acompanhamento"
          rotulo="Ano"
          larguraClasse="sm:col-span-2"
          value={ano}
          onChange={(e) => setAno(Number(e.target.value))}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              Ano {n}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="baciloscopia"
          rotulo="Baciloscopia"
          larguraClasse="sm:col-span-2"
          dica="Positiva marca suspeita de falência automaticamente."
          value={baciloscopia}
          onChange={(e) => setBaciloscopia(e.target.value as ResultadoBaciloscopia | "")}
        >
          <option value="">Não informada</option>
          {opcoes(RotuloResultadoBaciloscopia).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Campo
          id="conduta_pos_alta"
          rotulo="Conduta"
          larguraClasse="sm:col-span-2"
          value={conduta}
          onChange={(e) => setConduta(e.target.value)}
        />
      </Bloco>

      <button
        type="button"
        onClick={() => gravar.mutate()}
        disabled={gravar.isPending}
        className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
      >
        {gravar.isPending ? "Gravando…" : "Registrar ano"}
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------- Aba */

export function AbaVigilancia() {
  const paciente = usePacienteDoProntuario();

  return (
    <div className="space-y-8">
      <SecaoContatos paciente={paciente.id_pessoa} />
      <hr className="border-slate-200" />
      <SecaoReacoes paciente={paciente.id_pessoa} />
      <hr className="border-slate-200" />
      <SecaoPosAlta paciente={paciente.id_pessoa} />
    </div>
  );
}
