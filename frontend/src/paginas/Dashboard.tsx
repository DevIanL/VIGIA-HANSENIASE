/**
 * Dashboard — o painel operacional e epidemiológico do ambulatório.
 *
 * Abre na **Visão geral**, que responde à pergunta do início do turno (quem eu preciso
 * buscar hoje?) e traz os indicadores do Ministério da Saúde. As outras abas
 * detalham o perfil dos casos, os desfechos, as pendências e a produção.
 *
 * Nenhuma regra clínica nem indicador é calculado nesta tela. A fila chega de
 * `/api/alertas/pqt/` e todo o resto de `/api/indicadores/`. O seletor de período
 * vale para o que é histórico; pendências e fila são sempre as de hoje.
 */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import {
  listarContatosComSintomas,
  listarExamesPendentes,
  obterIndicadores,
  obterPainelAlertas,
} from "../api/recursos";
import { Cartao } from "../componentes/Cartao";
import { CartaoIndicador } from "../componentes/dashboard/CartaoIndicador";
import { FilaPQT } from "../componentes/dashboard/FilaPQT";
import { GraficoBarras, GraficoSerieMensal } from "../componentes/dashboard/graficos";
import { ListaPendencia } from "../componentes/dashboard/ListaPendencia";
import { formatarData } from "../formato";
import type { DataISO, IPainelIndicadores } from "../types";

/* ------------------------------------------------------------------ Período */

/** Data local em `YYYY-MM-DD` — `toISOString()` daria a data em UTC. */
function iso(data: Date): DataISO {
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${data.getFullYear()}-${m}-${d}`;
}

const PERIODOS = {
  mes: "Mês atual",
  "12m": "Últimos 12 meses",
  ano: "Ano corrente",
  livre: "Personalizado",
} as const;
type Periodo = keyof typeof PERIODOS;

function intervalo(periodo: Exclude<Periodo, "livre">): { inicio: DataISO; fim: DataISO } {
  const hoje = new Date();
  const fim = iso(hoje);
  if (periodo === "mes") {
    return { inicio: iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), fim };
  }
  if (periodo === "ano") return { inicio: iso(new Date(hoje.getFullYear(), 0, 1)), fim };
  const inicio = new Date(hoje.getFullYear() - 1, hoje.getMonth(), hoje.getDate() + 1);
  return { inicio: iso(inicio), fim };
}

function SeletorPeriodo({
  periodo,
  livre,
  aoMudarPeriodo,
  aoMudarLivre,
}: {
  periodo: Periodo;
  livre: { inicio: DataISO; fim: DataISO };
  aoMudarPeriodo: (p: Periodo) => void;
  aoMudarLivre: (l: { inicio: DataISO; fim: DataISO }) => void;
}) {
  const campo =
    "rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Período"
        className="inline-flex flex-wrap rounded-md border border-slate-300 bg-white p-0.5"
      >
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => aoMudarPeriodo(p)}
            aria-pressed={periodo === p}
            className={`rounded px-3 py-1 text-sm font-medium transition ${
              periodo === p ? "bg-teal-700 text-white" : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            {PERIODOS[p]}
          </button>
        ))}
      </div>
      {periodo === "livre" && (
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="date"
            aria-label="Início do período"
            value={livre.inicio}
            max={livre.fim}
            onChange={(e) => e.target.value && aoMudarLivre({ ...livre, inicio: e.target.value })}
            className={campo}
          />
          até
          <input
            type="date"
            aria-label="Fim do período"
            value={livre.fim}
            min={livre.inicio}
            onChange={(e) => e.target.value && aoMudarLivre({ ...livre, fim: e.target.value })}
            className={campo}
          />
        </div>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------- Abas */

const ABAS = {
  geral: "Visão geral",
  epidemiologia: "Epidemiologia",
  tratamento: "Tratamento",
  pendencias: "Pendências",
  producao: "Produção e contatos",
} as const;
type Aba = keyof typeof ABAS;

function Grade({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 lg:grid-cols-2">{children}</div>;
}

function Contadores({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{children}</div>;
}

function AbaEpidemiologia({ dados }: { dados: IPainelIndicadores["epidemiologico"] }) {
  const tipo = (chave: string) =>
    dados.por_classificacao_epidemiologica.find((f) => f.chave === chave)?.total ?? 0;
  return (
    <div className="space-y-4">
      <Contadores>
        <Cartao
          titulo="Notificações"
          valor={dados.total_notificacoes}
          detalhe="fichas SINAN no período"
        />
        <Cartao titulo="Casos novos" valor={tipo("CASO_NOVO")} detalhe="primeiro diagnóstico" />
        <Cartao
          titulo="Recidivas"
          valor={tipo("RECIDIVA")}
          detalhe="nova notificação após a alta"
        />
        <Cartao
          titulo="Transferências"
          valor={tipo("TRANSFERENCIA")}
          detalhe="recebidas de outro serviço"
        />
      </Contadores>
      <GraficoSerieMensal serie={dados.serie_mensal} />
      <Grade>
        <GraficoBarras titulo="Forma clínica" fatias={dados.por_forma_clinica} />
        <GraficoBarras titulo="Modo de detecção" fatias={dados.por_modo_deteccao} />
        <GraficoBarras
          titulo="GIF no diagnóstico"
          subtitulo="Casos novos, pela ANS inicial"
          fatias={dados.gif_no_diagnostico}
        />
        <GraficoBarras
          titulo="Faixa etária"
          subtitulo="Idade na data da notificação"
          fatias={dados.por_faixa_etaria}
        />
        <GraficoBarras titulo="Sexo" fatias={dados.por_sexo} />
        <GraficoBarras
          titulo="Classificação operacional"
          fatias={dados.por_classificacao_operacional}
        />
        <GraficoBarras
          titulo="Bairros com mais casos"
          subtitulo="Os 10 primeiros"
          fatias={dados.por_bairro}
        />
        <GraficoBarras
          titulo="UBS de referência"
          subtitulo="As 10 primeiras"
          fatias={dados.por_unidade}
        />
      </Grade>
    </div>
  );
}

function AbaTratamento({ dados }: { dados: IPainelIndicadores["desfechos"] }) {
  return (
    <div className="space-y-4">
      <Contadores>
        <Cartao
          titulo="Em tratamento agora"
          valor={dados.em_tratamento}
          detalhe="fichas SINAN sem alta"
        />
        <Cartao
          titulo="Altas no período"
          valor={dados.total_altas}
          detalhe="todos os tipos de alta"
        />
        <Cartao
          titulo="Doses registradas"
          valor={dados.doses_registradas}
          detalhe={`${dados.doses_com_reacao_adversa} com reação adversa`}
        />
        <Cartao
          titulo="Reações iniciadas"
          valor={dados.total_reacoes}
          detalhe="reações hansênicas no período"
        />
      </Contadores>
      <Grade>
        <GraficoBarras titulo="Altas por tipo" fatias={dados.altas_por_tipo} />
        <GraficoBarras
          titulo="Reação ou recidiva"
          subtitulo="Sintomas até 5 anos da alta = reação; depois, recidiva"
          fatias={dados.reacoes_por_classificacao}
        />
        <GraficoBarras titulo="Reações por tipo" fatias={dados.reacoes_por_tipo} />
        <GraficoBarras titulo="Medicação das reações" fatias={dados.reacoes_por_medicacao} />
      </Grade>
    </div>
  );
}

function AbaProducao({ dados }: { dados: IPainelIndicadores["producao"] }) {
  const c = dados.contatos;
  return (
    <div className="space-y-4">
      <Contadores>
        <Cartao titulo="Triagens" valor={dados.triagens} detalhe="chegadas pela porta aberta" />
        <Cartao
          titulo="Avaliações clínicas"
          valor={dados.avaliacoes_clinicas}
          detalhe="exame dermatológico"
        />
        <Cartao
          titulo="Avaliações neurológicas"
          valor={dados.avaliacoes_neurologicas}
          detalhe="ANS realizadas"
        />
        <Cartao
          titulo="Atendimentos multidisciplinares"
          valor={dados.atendimentos_multidisciplinares}
          detalhe="serviço social, fisioterapia, psicologia"
        />
      </Contadores>
      <Grade>
        <GraficoBarras titulo="Triagens por desfecho" fatias={dados.triagens_por_desfecho} />
        <GraficoBarras
          titulo="Triagens por origem"
          fatias={dados.triagens_por_origem}
          larguraRotulo={170}
        />
        <GraficoBarras
          titulo="Atendimentos por especialidade"
          fatias={dados.multidisciplinar_por_especialidade}
        />
        <GraficoBarras
          titulo="Contatos dos casos notificados"
          subtitulo="Do registro ao monitoramento"
          fatias={[
            { chave: "registrados", rotulo: "Registrados", total: c.registrados },
            { chave: "testados", rotulo: "Com teste rápido", total: c.testados },
            { chave: "reagentes", rotulo: "Reagentes", total: c.reagentes },
            { chave: "monitoramento", rotulo: "Em monitoramento", total: c.em_monitoramento },
          ]}
        />
        <GraficoBarras
          titulo="Conduta com os contatos"
          fatias={c.por_desfecho_conduta}
          larguraRotulo={170}
        />
      </Grade>
    </div>
  );
}

function AbaPendencias({ dados }: { dados: IPainelIndicadores["pendencias"] }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500">
        Situação de hoje — o período escolhido não se aplica às pendências.
      </p>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {dados.map((p) => (
          <ListaPendencia key={p.chave} pendencia={p} />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- Página */

export function Dashboard() {
  const [aba, setAba] = useState<Aba>("geral");
  const [periodo, setPeriodo] = useState<Periodo>("12m");
  const [livre, setLivre] = useState(() => intervalo("12m"));
  const { inicio, fim } = periodo === "livre" ? livre : intervalo(periodo);

  const painel = useQuery({ queryKey: ["alertas-pqt"], queryFn: obterPainelAlertas });
  const exames = useQuery({ queryKey: ["exames-pendentes"], queryFn: listarExamesPendentes });
  const contatos = useQuery({
    queryKey: ["contatos-sintomaticos"],
    queryFn: listarContatosComSintomas,
  });
  const indicadores = useQuery({
    queryKey: ["indicadores", inicio, fim],
    queryFn: () => obterIndicadores(inicio, fim),
    placeholderData: (anterior) => anterior,
  });

  function atualizar() {
    void painel.refetch();
    void exames.refetch();
    void contatos.refetch();
    void indicadores.refetch();
  }

  const dados = indicadores.data;
  const baciloscopiaPendente = dados?.pendencias.find((p) => p.chave === "baciloscopia_pendente");
  const urgentes = dados?.pendencias
    .filter((p) => p.gravidade === "alta")
    .reduce((soma, p) => soma + p.total, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-slate-500">
            {/* O período vem do seletor, não da resposta: se a API falhar, o usuário
                ainda vê qual recorte pediu em vez de um "carregando" eterno. */}
            {formatarData(inicio)} a {formatarData(fim)}
            {indicadores.isFetching && " · atualizando…"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SeletorPeriodo
            periodo={periodo}
            livre={livre}
            aoMudarPeriodo={setPeriodo}
            aoMudarLivre={setLivre}
          />
          <button
            type="button"
            onClick={atualizar}
            disabled={painel.isFetching || indicadores.isFetching}
            className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Atualizar
          </button>
        </div>
      </div>

      {/* Sem `overflow-x-auto`: ele força `overflow-y: auto`, e o `-mb-px` das abas
          (que põe o sublinhado sobre a borda) virava 1px de transbordo — o navegador
          desenhava setas de rolagem mesmo com tudo cabendo. Em tela estreita, quebra. */}
      <nav aria-label="Seções do dashboard" className="flex flex-wrap gap-1 border-b border-slate-200">
        {(Object.keys(ABAS) as Aba[]).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAba(a)}
            aria-current={aba === a ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition ${
              aba === a
                ? "border-teal-700 text-teal-800"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {ABAS[a]}
            {a === "pendencias" && urgentes ? (
              <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-800">
                {urgentes}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      {indicadores.isError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
          Não foi possível carregar os indicadores: {indicadores.error.message}
        </p>
      )}

      {aba === "geral" && (
        <div className="space-y-6">
          {painel.isError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
              Não foi possível carregar os alertas: {painel.error.message}
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Cartao
                titulo="Faltaram"
                valor={painel.data?.resumo.vermelho ?? "…"}
                detalhe="29 dias ou mais sem dose"
                destaque="vermelho"
              />
              <Cartao
                titulo="Retorno próximo"
                valor={painel.data?.resumo.amarelo ?? "…"}
                detalhe="entre o 21º e o 28º dia"
                destaque="amarelo"
              />
              <Cartao
                titulo="Em dia"
                valor={painel.data?.resumo.em_dia ?? "…"}
                detalhe="dentro da janela de 28 dias"
              />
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
          )}

          {baciloscopiaPendente && baciloscopiaPendente.total > 0 && (
            <ListaPendencia pendencia={baciloscopiaPendente} />
          )}

          <section className="space-y-3">
            <div>
              <h2 className="font-semibold">Indicadores do Ministério da Saúde</h2>
              <p className="text-xs text-slate-500">
                Calculados no período escolhido. Abra "Fórmula" para ver como cada um é
                obtido e as simplificações adotadas.
              </p>
            </div>
            {dados ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {dados.indicadores_ms.map((i) => (
                  <CartaoIndicador key={i.chave} indicador={i} />
                ))}
              </div>
            ) : (
              !indicadores.isError && <p className="text-slate-500">Carregando indicadores…</p>
            )}
          </section>

          {painel.data && <FilaPQT alertas={painel.data.alertas} resumo={painel.data.resumo} />}
        </div>
      )}

      {aba !== "geral" && !dados && !indicadores.isError && (
        <p className="text-slate-500">Carregando…</p>
      )}
      {dados && aba === "epidemiologia" && <AbaEpidemiologia dados={dados.epidemiologico} />}
      {dados && aba === "tratamento" && <AbaTratamento dados={dados.desfechos} />}
      {dados && aba === "pendencias" && <AbaPendencias dados={dados.pendencias} />}
      {dados && aba === "producao" && <AbaProducao dados={dados.producao} />}
    </div>
  );
}
