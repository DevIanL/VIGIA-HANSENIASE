/**
 * Aba de confirmação de diagnóstico — a ficha SINAN.
 *
 * É a virada da jornada: notificar transforma um suspeito em paciente em tratamento
 * ativo e o coloca no motor de alertas da Fase 3. Encerrar com alta faz o caminho
 * inverso, e o tipo de alta decide para onde a pessoa vai — cura abre o controle
 * quinquenal, abandono entra na lista de busca ativa de longo prazo.
 *
 * Uma pessoa acumula fichas ao longo da vida: recidiva gera notificação nova, e não
 * edição da antiga. Por isso a tela lista todas e a situação da pessoa é derivada
 * pelo backend a partir da **mais recente**.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ErroApi } from "../../api/cliente";
import { atualizarConfirmacao, criarConfirmacao, listarConfirmacoes } from "../../api/recursos";
import { Bloco, Campo, Selecao } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { digitosDigitados, formatarData } from "../../formato";
import {
  ClassificacaoEpidemiologica,
  ClassificacaoOperacional,
  EsquemaTerapeutico,
  FormaClinica,
  ModoDeteccao,
  RotuloClassificacaoEpidemiologica,
  RotuloClassificacaoOperacional,
  RotuloEsquemaTerapeutico,
  RotuloFormaClinica,
  RotuloModoDeteccao,
  RotuloTipoAlta,
  TipoAlta,
  opcoes,
  type IConfirmacaoDiagnostico,
  type IErroValidacao,
  type PayloadConfirmacaoDiagnostico,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

function hojeISO(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

function fichaEmBranco(pessoa: string): PayloadConfirmacaoDiagnostico {
  return {
    numero_sinan: null,
    data_notificacao: hojeISO(),
    forma_clinica: FormaClinica.INDETERMINADA,
    classificacao_operacional: ClassificacaoOperacional.PB,
    esquema_terapeutico: EsquemaTerapeutico.PQT_PB,
    classificacao_epidemiologica: ClassificacaoEpidemiologica.CASO_NOVO,
    modo_deteccao: ModoDeteccao.DEMANDA_ESPONTANEA,
    baciloscopia_diagnostico: null,
    baciloscopia_alta: null,
    data_alta: null,
    tipo_alta: "",
    pessoa,
  };
}

function paraFormulario(c: IConfirmacaoDiagnostico): PayloadConfirmacaoDiagnostico {
  return {
    numero_sinan: c.numero_sinan,
    data_notificacao: c.data_notificacao,
    forma_clinica: c.forma_clinica,
    classificacao_operacional: c.classificacao_operacional,
    esquema_terapeutico: c.esquema_terapeutico,
    classificacao_epidemiologica: c.classificacao_epidemiologica,
    modo_deteccao: c.modo_deteccao,
    baciloscopia_diagnostico: c.baciloscopia_diagnostico,
    baciloscopia_alta: c.baciloscopia_alta,
    data_alta: c.data_alta,
    tipo_alta: c.tipo_alta,
    pessoa: c.pessoa,
  };
}

function Formulario({
  inicial,
  identificador,
  aoGravar,
  aoCancelar,
}: {
  inicial: PayloadConfirmacaoDiagnostico;
  identificador: string | null;
  aoGravar: (id: string) => void;
  /** Desiste da ficha nova sem gravar. */
  aoCancelar: () => void;
}) {
  const cliente = useQueryClient();
  const [ficha, setFicha] = useState(inicial);
  const [erros, setErros] = useState<IErroValidacao>({});
  const [falha, setFalha] = useState<string | null>(null);

  function alterar<K extends keyof PayloadConfirmacaoDiagnostico>(
    campo: K,
    valor: PayloadConfirmacaoDiagnostico[K],
  ) {
    setFicha((atual) => ({ ...atual, [campo]: valor }));
  }

  const salvar = useMutation({
    mutationFn: () =>
      identificador === null ? criarConfirmacao(ficha) : atualizarConfirmacao(identificador, ficha),
    onSuccess: async (gravada) => {
      await cliente.invalidateQueries();
      aoGravar(gravada.id_confirmacao);
    },
    onError: (e) => {
      if (e instanceof ErroApi && e.errosDeCampo !== null) {
        setErros(e.errosDeCampo);
        setFalha(null);
      } else {
        setErros({});
        setFalha(e instanceof Error ? e.message : "Não foi possível gravar a ficha.");
      }
    },
  });

  const encerrando = ficha.data_alta !== null && ficha.data_alta !== "";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        setFalha(null);
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <Bloco
        titulo="Notificação"
        descricao="Ao gravar sem data de alta, a pessoa passa a constar como em tratamento e entra no motor de alertas."
      >
        <Campo
          id="numero_sinan"
          rotulo="Número SINAN"
          larguraClasse="sm:col-span-3"
          inputMode="numeric"
          dica="Só números. Pode ficar em branco até a notificação sair."
          value={ficha.numero_sinan ?? ""}
          erro={erros.numero_sinan}
          onChange={(e) => alterar("numero_sinan", digitosDigitados(e.target.value, 50) || null)}
        />
        <Campo
          id="data_notificacao"
          rotulo="Data da notificação"
          type="date"
          required
          larguraClasse="sm:col-span-3"
          value={ficha.data_notificacao}
          erro={erros.data_notificacao}
          onChange={(e) => alterar("data_notificacao", e.target.value)}
        />
        <Selecao
          id="modo_deteccao"
          rotulo="Modo de detecção"
          required
          larguraClasse="sm:col-span-3"
          value={ficha.modo_deteccao}
          erro={erros.modo_deteccao}
          onChange={(e) => alterar("modo_deteccao", e.target.value as ModoDeteccao)}
        >
          {opcoes(RotuloModoDeteccao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="classificacao_epidemiologica"
          rotulo="Classificação epidemiológica"
          required
          larguraClasse="sm:col-span-3"
          value={ficha.classificacao_epidemiologica}
          erro={erros.classificacao_epidemiologica}
          onChange={(e) =>
            alterar("classificacao_epidemiologica", e.target.value as ClassificacaoEpidemiologica)
          }
        >
          {opcoes(RotuloClassificacaoEpidemiologica).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
      </Bloco>

      <Bloco
        titulo="Classificação clínica"
        descricao="A classificação operacional define a duração do esquema: 6 doses no PB, 12 no MB."
      >
        <Campo
          id="baciloscopia_diagnostico"
          rotulo="Baciloscopia / diagnóstico (índice)"
          type="number"
          min={0}
          max={6}
          step="0.01"
          larguraClasse="sm:col-span-6"
          value={ficha.baciloscopia_diagnostico ?? ""}
          erro={erros.baciloscopia_diagnostico}
          dica={
            ficha.baciloscopia_diagnostico === null
              ? "0 significa negativa."
              : Number(ficha.baciloscopia_diagnostico) === 0
                ? "Negativa"
                : "Positiva — repetir na alta."
          }
          onChange={(e) => alterar("baciloscopia_diagnostico", e.target.value || null)}
        />
        <Selecao
          id="forma_clinica"
          rotulo="Forma clínica"
          required
          larguraClasse="sm:col-span-2"
          value={ficha.forma_clinica}
          erro={erros.forma_clinica}
          onChange={(e) => alterar("forma_clinica", e.target.value as FormaClinica)}
        >
          {opcoes(RotuloFormaClinica).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="classificacao_operacional"
          rotulo="Classificação operacional"
          required
          larguraClasse="sm:col-span-2"
          value={ficha.classificacao_operacional}
          erro={erros.classificacao_operacional}
          onChange={(e) =>
            alterar("classificacao_operacional", e.target.value as ClassificacaoOperacional)
          }
        >
          {opcoes(RotuloClassificacaoOperacional).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="esquema_terapeutico"
          rotulo="Esquema terapêutico"
          required
          larguraClasse="sm:col-span-2"
          value={ficha.esquema_terapeutico}
          erro={erros.esquema_terapeutico}
          onChange={(e) => alterar("esquema_terapeutico", e.target.value as EsquemaTerapeutico)}
        >
          {opcoes(RotuloEsquemaTerapeutico).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
      </Bloco>

      <Bloco
        titulo="Encerramento"
        descricao="Preencher a data de alta encerra o tratamento e tira o paciente do motor de alertas. O tipo de alta decide o destino da pessoa."
      >
        <Campo
          id="data_alta"
          rotulo="Data da alta"
          type="date"
          larguraClasse="sm:col-span-3"
          dica="Em branco enquanto o tratamento estiver em curso."
          value={ficha.data_alta ?? ""}
          erro={erros.data_alta}
          onChange={(e) => {
            const valor = e.target.value === "" ? null : e.target.value;
            alterar("data_alta", valor);
            if (valor === null) {
              alterar("tipo_alta", "");
              alterar("baciloscopia_alta", null);
            }
          }}
        />
        <Selecao
          id="tipo_alta"
          rotulo="Tipo de alta"
          required={encerrando}
          disabled={!encerrando}
          larguraClasse="sm:col-span-3"
          dica={
            encerrando
              ? "Obrigatório: o banco recusa alta sem tipo."
              : "Habilita ao informar a data de alta."
          }
          value={ficha.tipo_alta}
          erro={erros.tipo_alta}
          onChange={(e) => alterar("tipo_alta", e.target.value as TipoAlta | "")}
        >
          <option value="">Selecione…</option>
          {opcoes(RotuloTipoAlta).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Campo
          id="baciloscopia_alta"
          rotulo="Baciloscopia / alta (índice)"
          type="number"
          min={0}
          max={6}
          step="0.01"
          larguraClasse="sm:col-span-3"
          disabled={!encerrando}
          value={ficha.baciloscopia_alta ?? ""}
          erro={erros.baciloscopia_alta}
          dica={
            ficha.baciloscopia_alta === null
              ? "Repetir na alta se o diagnóstico foi positivo."
              : Number(ficha.baciloscopia_alta) === 0
                ? "Negativa"
                : "Positiva — repetir anualmente até zerar."
          }
          onChange={(e) => alterar("baciloscopia_alta", e.target.value || null)}
        />
        {encerrando && ficha.tipo_alta === TipoAlta.CURA && (
          <p className="sm:col-span-6 rounded-md bg-violet-50 px-3 py-2 text-sm text-violet-900">
            Alta por cura move o paciente para <strong>pós-alta</strong> e abre o acompanhamento
            quinquenal.
          </p>
        )}
        {encerrando && ficha.tipo_alta === TipoAlta.ABANDONO && (
          <p className="sm:col-span-6 rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
            Alta por abandono marca a pessoa como <strong>abandono de tratamento</strong>,
            mantendo-a localizável para busca ativa de longo prazo.
          </p>
        )}
      </Bloco>

      {falha !== null && (
        <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {falha}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending
            ? "Gravando…"
            : identificador === null
              ? "Notificar caso"
              : "Salvar ficha"}
        </button>
        {identificador === null && (
          <button type="button" onClick={aoCancelar} className="text-sm text-slate-600 underline">
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}

export function AbaDiagnostico() {
  const paciente = usePacienteDoProntuario();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [nova, setNova] = useState(false);

  const fichas = useQuery({
    queryKey: ["confirmacoes", paciente.id_pessoa],
    queryFn: () => listarConfirmacoes(paciente.id_pessoa),
  });

  if (fichas.isPending) return <p className="text-slate-500">Carregando fichas…</p>;
  if (fichas.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {fichas.error.message}
      </p>
    );
  }

  const lista = fichas.data.results;
  const atual = nova
    ? null
    : (lista.find((c) => c.id_confirmacao === escolhida) ?? lista[0] ?? null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          {lista.map((c) => (
            <button
              key={c.id_confirmacao}
              type="button"
              onClick={() => {
                setNova(false);
                setEscolhida(c.id_confirmacao);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                !nova && c.id_confirmacao === atual?.id_confirmacao
                  ? "border-teal-700 bg-teal-50 text-teal-800"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {formatarData(c.data_notificacao)}
              <span className="ml-1.5 text-xs text-slate-500">
                {c.numero_sinan ?? "sem SINAN"} · {c.esta_ativo ? "em tratamento" : "encerrada"}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNova(true);
            setEscolhida(null);
          }}
          className="ml-auto rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Nova notificação
        </button>
      </div>

      {lista.length > 0 && nova && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Este paciente já tem notificação. Abra uma nova apenas em caso de{" "}
          <strong>recidiva</strong> — a ficha anterior permanece no histórico.
        </p>
      )}

      {atual === null && !nova ? (
        <EstadoVazio>
          Nenhuma notificação SINAN registrada para {paciente.nome_completo}.
          <br />
          Clique em <strong>Nova notificação</strong> quando o diagnóstico for confirmado.
        </EstadoVazio>
      ) : (
        <Formulario
          key={atual?.id_confirmacao ?? "nova"}
          identificador={atual?.id_confirmacao ?? null}
          inicial={atual === null ? fichaEmBranco(paciente.id_pessoa) : paraFormulario(atual)}
          aoGravar={(id) => {
            setNova(false);
            setEscolhida(id);
          }}
          aoCancelar={() => setNova(false)}
        />
      )}
    </div>
  );
}
