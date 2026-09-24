/**
 * Tela de início: a porta de entrada depois do login.
 *
 * Situa quem acabou de chegar — um resumo do dia, atalhos para as tarefas mais comuns
 * e o caminho que o paciente percorre no ambulatório. A fila detalhada fica no Dashboard.
 *
 * Os números do resumo são os mesmos do Dashboard e usam as mesmas `queryKey`s: o cache
 * é compartilhado, e nenhuma regra clínica é recalculada aqui.
 */

import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import {
  listarContatosComSintomas,
  listarExamesPendentes,
  obterPainelAlertas,
} from "../api/recursos";
import { AVALIACOES } from "../avaliacoes";
import { Cartao } from "../componentes/Cartao";
import {
  ICONE_DA_AVALIACAO,
  IconeDashboard,
  IconeFarmacia,
  IconeNovaTriagem,
  IconePacientes,
  IconeRecepcao,
} from "../componentes/icones";
import { rotuloDosPerfis, type SessaoAutenticada } from "../sessao";

function saudacao(hora: number): string {
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

const ATALHOS = [
  {
    para: "/recepcao/nova",
    rotulo: "Nova triagem",
    descricao: "Cadastrar quem chegou pela porta aberta",
    icone: IconeNovaTriagem,
  },
  {
    para: "/recepcao",
    rotulo: "Recepção",
    descricao: "Triagens do dia e seus desfechos",
    icone: IconeRecepcao,
  },
  {
    para: "/pacientes",
    rotulo: "Buscar paciente",
    descricao: "Abrir o prontuário unificado",
    icone: IconePacientes,
  },
  {
    para: "/farmacia",
    rotulo: "Farmácia",
    descricao: "Dispensar a cartela da PQT",
    icone: IconeFarmacia,
  },
  {
    para: "/dashboard",
    rotulo: "Dashboard",
    descricao: "Fila de busca ativa por criticidade",
    icone: IconeDashboard,
  },
  ...AVALIACOES.map((a) => ({
    para: `/${a.caminho}`,
    rotulo: a.rotulo,
    descricao: "Escolher o paciente e registrar",
    icone: ICONE_DA_AVALIACAO[a.caminho],
  })),
];

const JORNADA = [
  {
    titulo: "Recepção e triagem",
    texto:
      "Quem chega pela porta aberta é cadastrado e triado. Caso descartado encerra a jornada, mas continua no banco para a estatística.",
    para: "/recepcao",
  },
  {
    titulo: "Avaliações",
    texto:
      "Avaliação clínica com o mapa de lesões, a neurológica simplificada (o GIF é calculado a partir dos achados) e as fichas multidisciplinares.",
    para: "/avaliacao-clinica",
  },
  {
    titulo: "Diagnóstico (SINAN)",
    texto:
      "A confirmação espelha a ficha de notificação e abre o tratamento. A situação do paciente é sempre derivada das fichas, nunca digitada.",
    para: "/diagnostico",
  },
  {
    titulo: "PQT e farmácia",
    texto:
      "Retorno a cada 28 dias: amarelo a partir do 21º dia, vermelho a partir do 29º. A farmácia bloqueia medicamento teratogênico sem a validação mensal da enfermagem.",
    para: "/farmacia",
  },
  {
    titulo: "Vigilância",
    texto:
      "Árvore de contatos domiciliares, monitoramento de teste rápido reagente, reações hansênicas e acompanhamento pós-alta.",
    para: "/vigilancia",
  },
];

function ResumoDoDia() {
  const painel = useQuery({ queryKey: ["alertas-pqt"], queryFn: obterPainelAlertas });
  const exames = useQuery({ queryKey: ["exames-pendentes"], queryFn: listarExamesPendentes });
  const contatos = useQuery({
    queryKey: ["contatos-sintomaticos"],
    queryFn: listarContatosComSintomas,
  });

  if (painel.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
        Não foi possível carregar o resumo: {painel.error.message}
      </p>
    );
  }

  const resumo = painel.data?.resumo;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Cartao
        titulo="Faltaram"
        valor={resumo?.vermelho ?? "…"}
        detalhe="29 dias ou mais sem dose"
        destaque="vermelho"
      />
      <Cartao
        titulo="Retorno próximo"
        valor={resumo?.amarelo ?? "…"}
        detalhe="entre o 21º e o 28º dia"
        destaque="amarelo"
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
  );
}

export function Inicio({ sessao }: { sessao: SessaoAutenticada }) {
  const agora = new Date();
  const hoje = agora.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {saudacao(agora.getHours())}, {sessao.nome}
        </h1>
        <p className="text-sm text-slate-500">
          {rotuloDosPerfis(sessao)} · {hoje}
        </p>
      </div>

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">Resumo do dia</h2>
          <Link
            to="/dashboard"
            className="text-sm font-medium text-teal-700 hover:text-teal-900"
          >
            Ver dashboard completo →
          </Link>
        </div>
        <ResumoDoDia />
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Atalhos</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {ATALHOS.map((atalho) => (
            <Link
              key={atalho.para}
              to={atalho.para}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-teal-300 hover:bg-teal-50"
            >
              <span className="rounded-md bg-teal-50 p-2 text-teal-700">
                <atalho.icone />
              </span>
              <span className="leading-tight">
                <span className="block text-sm font-semibold text-slate-900">
                  {atalho.rotulo}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">{atalho.descricao}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">A jornada do paciente</h2>
        <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {JORNADA.map((etapa, i) => (
            <li
              key={etapa.titulo}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-700 text-xs font-bold text-white">
                  {i + 1}
                </span>
                <span className="text-sm font-semibold">{etapa.titulo}</span>
              </div>
              <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600">{etapa.texto}</p>
              <Link
                to={etapa.para}
                className="mt-3 text-xs font-medium text-teal-700 hover:text-teal-900"
              >
                Abrir →
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
