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
 *
 * O contato novo é cadastrado aqui, e não na recepção: lá ele entraria como
 * suspeito. Por aqui ele nasce `CONTATO`, com o vínculo gravado na mesma transação.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { ErroApi } from "../../api/cliente";
import {
  atualizarAcompanhamentoPosAlta,
  atualizarReacao,
  atualizarVinculoContato,
  cadastrarContato,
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
import { fichaDeContato, semSituacao } from "../../cadastroPessoa";
import { BuscaPessoa } from "../../componentes/BuscaPessoa";
import { Bloco, Campo, Marcacao, Selecao } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { FichaCadastral } from "../../componentes/FichaCadastral";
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
  type IErroValidacao,
  type IPessoa,
  type IVinculoContato,
  type PayloadPessoa,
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

      {lista.data?.results.length === 0 && (
        <p className="text-sm text-slate-500">Nenhuma avaliação de monitoramento registrada.</p>
      )}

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
          {[0, 3, 6, 12].map((m) => (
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
  const [conduta, setConduta] = useState<DesfechoConduta | "">(vinculo.desfecho_conduta);
  const [outra, setOutra] = useState(vinculo.conduta_outra);
  const escolhas = [
    DesfechoConduta.BCG_VP,
    DesfechoConduta.BCG_VA,
    DesfechoConduta.AVALIACAO_MEDICA,
    DesfechoConduta.OUTROS,
  ];

  const atualizar = useMutation({
    mutationFn: (dados: Partial<IVinculoContato>) =>
      atualizarVinculoContato(vinculo.id_possui_contato, dados),
    onSuccess: () => cliente.invalidateQueries(),
  });

  const reagente = vinculo.resultado_teste_rapido === ResultadoTesteRapido.REAGENTE;

  return (
    <li
      className={`rounded-lg border p-3 ${reagente ? "border-amber-300 bg-amber-50/50" : "border-slate-200 bg-white"}`}
    >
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
          onClick={() => {
            if (!aberto) {
              setConduta(vinculo.desfecho_conduta);
              setOutra(vinculo.conduta_outra);
            }
            setAberto((a) => !a);
          }}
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
          {vinculo.desfecho_conduta ? RotuloDesfechoConduta[vinculo.desfecho_conduta] : "—"}
          {vinculo.conduta_outra && ` — ${vinculo.conduta_outra}`}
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
              value={conduta}
              onChange={(e) => setConduta(e.target.value as DesfechoConduta | "")}
            >
              <option value="">—</option>
              {vinculo.desfecho_conduta &&
                !escolhas.some((v) => v === vinculo.desfecho_conduta) && (
                  <option value={vinculo.desfecho_conduta} disabled>
                    {RotuloDesfechoConduta[vinculo.desfecho_conduta]} (registro anterior)
                  </option>
                )}
              {escolhas.map((valor) => (
                <option key={valor} value={valor}>
                  {RotuloDesfechoConduta[valor]}
                </option>
              ))}
            </Selecao>
            {conduta === DesfechoConduta.OUTROS && (
              <Campo
                id={`outra-conduta-${vinculo.id_possui_contato}`}
                rotulo="Especifique a conduta"
                required
                larguraClasse="sm:col-span-6"
                value={outra}
                onChange={(e) => setOutra(e.target.value)}
              />
            )}
            <button
              type="button"
              className="rounded-md border border-teal-600 px-3 py-1.5 text-sm text-teal-800 disabled:opacity-50 sm:col-span-3"
              disabled={
                atualizar.isPending || (conduta === DesfechoConduta.OUTROS && !outra.trim())
              }
              onClick={() =>
                atualizar.mutate({
                  desfecho_conduta: conduta,
                  conduta_outra: conduta === DesfechoConduta.OUTROS ? outra : "",
                })
              }
            >
              Salvar conduta
            </button>
          </div>

          <Monitoramentos pessoa={vinculo.contato} />
        </div>
      )}
    </li>
  );
}

/** Mensagem de uma falha que não é de campo — rede, permissão, erro do servidor. */
function mensagemDeFalha(falha: Error | null): string | null {
  if (falha === null) return null;
  if (falha instanceof ErroApi && falha.errosDeCampo !== null) return null;
  return falha.message;
}

function SecaoContatos({ paciente }: { paciente: IPessoa }) {
  const cliente = useQueryClient();
  const [novo, setNovo] = useState(false);
  const [cadastrando, setCadastrando] = useState(false);
  const [parentesco, setParentesco] = useState<GrauParentesco>(GrauParentesco.CONJUGE);
  const [tipo, setTipo] = useState<TipoContato>(TipoContato.DOMICILIAR);
  const [ficha, setFicha] = useState<PayloadPessoa>(() => fichaDeContato(paciente));
  const [erros, setErros] = useState<IErroValidacao>({});

  function alterarFicha<K extends keyof PayloadPessoa>(campo: K, valor: PayloadPessoa[K]) {
    setFicha((atual) => ({ ...atual, [campo]: valor }));
  }

  function fechar() {
    setNovo(false);
    setCadastrando(false);
    setFicha(fichaDeContato(paciente));
    setErros({});
  }

  const contatos = useQuery({
    queryKey: ["contatos", paciente.id_pessoa],
    queryFn: () => listarContatos(paciente.id_pessoa),
  });

  const vincular = useMutation({
    mutationFn: (contato: string) =>
      criarVinculoContato({
        paciente_indice: paciente.id_pessoa,
        contato,
        grau_parentesco: parentesco,
        tipo_contato: tipo,
        data_teste_rapido: null,
        resultado_teste_rapido: "",
        desfecho_conduta: "",
        conduta_outra: "",
      }),
    onSuccess: async () => {
      fechar();
      await cliente.invalidateQueries();
    },
  });

  const cadastrar = useMutation({
    mutationFn: () =>
      cadastrarContato({
        ...semSituacao(ficha),
        paciente_indice: paciente.id_pessoa,
        grau_parentesco: parentesco,
        tipo_contato: tipo,
      }),
    onSuccess: async () => {
      fechar();
      await cliente.invalidateQueries();
    },
    onError: (falha) => {
      setErros(falha instanceof ErroApi ? (falha.errosDeCampo ?? {}) : {});
    },
  });

  const falha = mensagemDeFalha(vincular.error ?? cadastrar.error);

  const lista = contatos.data?.results ?? [];

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">Árvore de contatos</h3>
        <span className="text-xs text-slate-500">
          {contar(lista.length, "contato")} mapeado
          {lista.length === 1 ? "" : "s"}
        </span>
      </div>

      {lista.length === 0 ? (
        <EstadoVazio compacto>
          Nenhum coabitante mapeado ainda. Clique em <strong>Mapear contato</strong> para começar a
          árvore.
        </EstadoVazio>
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
          {cadastrando ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setErros({});
                cadastrar.mutate();
              }}
              className="space-y-4"
            >
              <p className="rounded-md bg-cyan-50 px-3 py-2 text-xs text-cyan-900">
                O contato entra como <strong>contato em vigilância</strong> — não como suspeito.
                Endereço, UBS e ACS vêm da casa de {paciente.nome_completo}; corrija se for contato
                social.
              </p>
              <FichaCadastral
                ficha={ficha}
                alterar={alterarFicha}
                erros={erros}
                numeroInicial={1}
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={cadastrar.isPending}
                  className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
                >
                  {cadastrar.isPending ? "Gravando…" : "Cadastrar e vincular"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCadastrando(false);
                    setErros({});
                  }}
                  className="text-sm text-slate-600 underline"
                >
                  Voltar à busca
                </button>
              </div>
            </form>
          ) : (
            <>
              <BuscaPessoa aoSelecionar={(p) => vincular.mutate(p.id_pessoa)} />
              <button
                type="button"
                onClick={() => setCadastrando(true)}
                className="rounded-md border border-teal-600 px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50"
              >
                Não encontrei — cadastrar novo contato
              </button>
            </>
          )}

          {falha !== null && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
              {falha}
            </p>
          )}

          <button type="button" onClick={fechar} className="text-sm text-slate-600 underline">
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
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoReacao>(TipoReacao.TIPO_1);
  const [medicacao, setMedicacao] = useState<Medicacao | "">("");
  const [medicacaoOutra, setMedicacaoOutra] = useState("");
  const [inicio, setInicio] = useState(hojeISO());
  const [editando, setEditando] = useState<string | null>(null);

  function fechar() {
    setAberto(false);
    setEditando(null);
    setTipo(TipoReacao.TIPO_1);
    setMedicacao("");
    setMedicacaoOutra("");
    setInicio(hojeISO());
  }

  const reacoes = useQuery({
    queryKey: ["reacoes", paciente],
    queryFn: () => listarReacoes(paciente),
  });
  const encerrar = useMutation({
    mutationFn: (id: string) => atualizarReacao(id, { data_fim: hojeISO() }),
    onSuccess: () => cliente.invalidateQueries(),
  });

  const gravar = useMutation({
    mutationFn: () => {
      const dados = {
        tipo_reacao: tipo,
        data_inicio: inicio,
        medicacao,
        medicacao_outra: medicacao === Medicacao.OUTRA ? medicacaoOutra : "",
      };
      return editando
        ? atualizarReacao(editando, dados)
        : registrarReacao({
            ...dados,
            pessoa: paciente,
            data_fim: null,
            conduta: "",
            confirmacao: null,
          });
    },
    onSuccess: async () => {
      fechar();
      await cliente.invalidateQueries();
    },
  });

  const reacoesRegistradas = reacoes.data?.results ?? [];

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Reações hansênicas</h3>
      <p className="text-xs text-slate-500">
        Tratamento paralelo à PQT. A classificação entre <strong>reação</strong> e{" "}
        <strong>recidiva</strong> é calculada pela distância até a última cura — até 5 anos é
        reação; depois, recidiva, que exige notificação SINAN nova.
      </p>

      {reacoes.isSuccess && reacoesRegistradas.length === 0 && (
        <EstadoVazio compacto>Nenhuma reação hansênica registrada.</EstadoVazio>
      )}

      <ul className="space-y-2">
        {reacoesRegistradas.map((r) => (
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
              {r.medicacao_outra && ` (${r.medicacao_outra})`}
            </div>
            {r.usa_medicamento_teratogenico && r.esta_ativa && (
              <p className="mt-2 text-xs font-medium text-red-900">
                Medicação teratogênica em uso — a farmácia exige a validação mensal de planejamento
                familiar.
              </p>
            )}
            {r.esta_ativa && (
              <button
                type="button"
                disabled={encerrar.isPending}
                onClick={() => {
                  if (window.confirm("Encerrar o tratamento desta reação hoje?"))
                    encerrar.mutate(r.id_reacao);
                }}
                className="mt-2 text-sm text-teal-700 underline"
              >
                Encerrar reação
              </button>
            )}
            <button
              type="button"
              className="ml-3 mt-2 text-sm text-teal-700 underline"
              onClick={() => {
                setEditando(r.id_reacao);
                setTipo(r.tipo_reacao);
                setMedicacao(r.medicacao);
                setMedicacaoOutra(r.medicacao_outra);
                setInicio(r.data_inicio);
                setAberto(true);
              }}
            >
              Editar reação
            </button>
          </li>
        ))}
      </ul>
      {encerrar.isError && (
        <p role="alert" className="text-sm text-red-800">
          {encerrar.error.message}
        </p>
      )}
      {gravar.isError && (
        <p role="alert" className="text-sm text-red-800">
          {gravar.error.message}
        </p>
      )}

      {aberto ? (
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
          {medicacao === Medicacao.OUTRA && (
            <Campo
              id="medicacao_outra"
              rotulo="Qual medicação?"
              required
              larguraClasse="sm:col-span-6"
              value={medicacaoOutra}
              onChange={(e) => setMedicacaoOutra(e.target.value)}
            />
          )}
          <Campo
            id="data_inicio_reacao"
            rotulo="Início"
            type="date"
            larguraClasse="sm:col-span-2"
            value={inicio}
            onChange={(e) => setInicio(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-6">
            <button
              type="button"
              onClick={() => gravar.mutate()}
              disabled={
                gravar.isPending ||
                !inicio ||
                (medicacao === Medicacao.OUTRA && !medicacaoOutra.trim())
              }
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
            >
              {gravar.isPending ? "Gravando…" : "Gravar reação"}
            </button>
            <button type="button" onClick={fechar} className="text-sm text-slate-600 underline">
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Registrar reação
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------- Controle quinquenal */

function SecaoPosAlta({ paciente }: { paciente: string }) {
  const cliente = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [ano, setAno] = useState(1);
  const [baciloscopia, setBaciloscopia] = useState<ResultadoBaciloscopia | "">("");
  const [indice, setIndice] = useState("");
  const [dataAvaliacao, setDataAvaliacao] = useState(hojeISO());
  const [suspeitaFalencia, setSuspeitaFalencia] = useState(false);
  const [conduta, setConduta] = useState("");

  function fechar() {
    setAberto(false);
    setBaciloscopia("");
    setConduta("");
  }

  const fichas = useQuery({
    queryKey: ["confirmacoes", paciente],
    queryFn: () => listarConfirmacoes(paciente),
  });
  const curada = fichas.data?.results.find((c) => c.data_alta !== null && c.tipo_alta === "CURA");

  const acompanhamentos = useQuery({
    queryKey: ["pos-alta", curada?.id_confirmacao],
    queryFn: () => listarAcompanhamentosPosAlta(curada!.id_confirmacao),
    enabled: curada !== undefined,
  });

  const feitos = acompanhamentos.data?.results ?? [];
  const maiorAno = Math.max(0, ...feitos.map((a) => a.ano_acompanhamento));
  const anos = [
    ...new Set([
      1,
      2,
      3,
      4,
      5,
      ...feitos.map((a) => a.ano_acompanhamento),
      ...(curada?.proxima_baciloscopia && maiorAno >= 5 ? [maiorAno + 1] : []),
    ]),
  ].sort((a, b) => a - b);

  function abrirAno(n: number) {
    const feito = feitos.find((a) => a.ano_acompanhamento === n);
    setAno(n);
    setBaciloscopia(feito?.resultado_baciloscopia ?? "");
    setIndice(feito?.indice_baciloscopico ?? "");
    setDataAvaliacao(feito?.data_avaliacao ?? hojeISO());
    setSuspeitaFalencia(feito?.suspeita_falencia ?? false);
    setConduta(feito?.conduta ?? "");
    setAberto(true);
  }

  const gravar = useMutation({
    mutationFn: () => {
      const dados = {
        confirmacao: curada!.id_confirmacao,
        ano_acompanhamento: ano,
        data_avaliacao: dataAvaliacao,
        resultado_baciloscopia:
          indice === ""
            ? baciloscopia
            : Number(indice) === 0
              ? ResultadoBaciloscopia.NEGATIVA
              : ResultadoBaciloscopia.POSITIVA,
        indice_baciloscopico: indice || null,
        suspeita_falencia: suspeitaFalencia,
        conduta,
      };
      const existente = feitos.find((a) => a.ano_acompanhamento === ano);
      return existente
        ? atualizarAcompanhamentoPosAlta(existente.id_acompanhamento, dados)
        : registrarAcompanhamentoPosAlta(dados);
    },
    onSuccess: async () => {
      fechar();
      await cliente.invalidateQueries();
    },
  });

  if (curada === undefined) {
    return (
      <section className="space-y-2">
        <h3 className="font-semibold">Controle quinquenal</h3>
        <p className="rounded-lg border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500">
          O acompanhamento de 5 anos começa após uma alta por cura. Nenhuma registrada para este
          paciente.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Controle quinquenal</h3>
      <p className="text-xs text-slate-500">
        Alta por cura em {formatarData(curada.data_alta)}. Controle anual por cinco anos, com
        repetição da baciloscopia enquanto o resultado permanecer positivo.
      </p>
      {curada.proxima_baciloscopia && (
        <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
          {curada.baciloscopia_alta === null && curada.proxima_baciloscopia === curada.data_alta
            ? "Baciloscopia da alta pendente"
            : "Próxima baciloscopia"}{" "}
          — {formatarData(curada.proxima_baciloscopia)}.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {anos.map((n) => {
          const feito = feitos.find((a) => a.ano_acompanhamento === n);
          const falencia = feito?.suspeita_falencia === true;
          return (
            <button
              type="button"
              onClick={() => abrirAno(n)}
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
                  ? feito.resultado_baciloscopia
                    ? RotuloResultadoBaciloscopia[feito.resultado_baciloscopia]
                    : "sem baciloscopia"
                  : "pendente"}
                {feito?.indice_baciloscopico != null && ` (${feito.indice_baciloscopico})`}
              </div>
              {falencia && (
                <div className="mt-0.5 text-xs font-semibold text-red-800">
                  suspeita de falência
                </div>
              )}
            </button>
          );
        })}
      </div>

      {aberto ? (
        <div className="space-y-3">
          <Bloco titulo="Registrar acompanhamento anual">
            <Selecao
              id="ano_acompanhamento"
              rotulo="Ano"
              larguraClasse="sm:col-span-2"
              value={ano}
              onChange={(e) => abrirAno(Number(e.target.value))}
            >
              {anos.map((n) => (
                <option key={n} value={n}>
                  Ano {n}
                </option>
              ))}
            </Selecao>
            <Campo
              id="indice_baciloscopico"
              rotulo="Índice baciloscópico"
              type="number"
              min={0}
              max={6}
              step="0.01"
              larguraClasse="sm:col-span-2"
              value={indice}
              dica="0 = negativo. Maior que 0 = positivo."
              onChange={(e) => setIndice(e.target.value)}
            />
            <Selecao
              id="baciloscopia"
              rotulo="Baciloscopia"
              larguraClasse="sm:col-span-2"
              dica="O índice informado define o resultado."
              disabled={indice !== ""}
              value={
                indice === ""
                  ? baciloscopia
                  : Number(indice) === 0
                    ? ResultadoBaciloscopia.NEGATIVA
                    : ResultadoBaciloscopia.POSITIVA
              }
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
              id="data_avaliacao_pos_alta"
              rotulo="Data da avaliação"
              type="date"
              larguraClasse="sm:col-span-3"
              value={dataAvaliacao}
              onChange={(e) => setDataAvaliacao(e.target.value)}
              required
            />
            <Campo
              id="conduta_pos_alta"
              rotulo="Conduta"
              larguraClasse="sm:col-span-2"
              value={conduta}
              onChange={(e) => setConduta(e.target.value)}
            />
            <div className="sm:col-span-6">
              <Marcacao
                id="suspeita_falencia"
                rotulo="Suspeita de falência terapêutica"
                checked={suspeitaFalencia}
                onChange={(e) => setSuspeitaFalencia(e.target.checked)}
              />
            </div>
          </Bloco>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => gravar.mutate()}
              disabled={
                gravar.isPending ||
                !dataAvaliacao ||
                (indice !== "" &&
                  (!Number.isFinite(Number(indice)) || Number(indice) < 0 || Number(indice) > 6))
              }
              className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
            >
              {gravar.isPending ? "Gravando…" : "Gravar ano"}
            </button>
            <button type="button" onClick={fechar} className="text-sm text-slate-600 underline">
              Cancelar
            </button>
          </div>
          {gravar.isError && (
            <p role="alert" className="text-sm text-red-800">
              {gravar.error.message}
            </p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            abrirAno(anos.find((n) => !feitos.some((a) => a.ano_acompanhamento === n)) ?? anos[0])
          }
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Registrar ano
        </button>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------- Aba */

export function AbaVigilancia() {
  const paciente = usePacienteDoProntuario();

  return (
    <div className="space-y-8">
      <SecaoContatos key={paciente.id_pessoa} paciente={paciente} />
      <hr className="border-slate-200" />
      <SecaoReacoes paciente={paciente.id_pessoa} />
      <hr className="border-slate-200" />
      <SecaoPosAlta paciente={paciente.id_pessoa} />
    </div>
  );
}
