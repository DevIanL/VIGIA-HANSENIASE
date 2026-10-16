/**
 * Raiz da aplicação.
 *
 * Decide entre login e sistema a partir da sessão, que é consultada uma vez no boot.
 * Essa chamada também é o que planta o cookie `csrftoken` no browser — por isso ela
 * acontece antes de qualquer tela, e não dentro do formulário de login.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { sessao as apiSessao } from "./api/recursos";
import { AVALIACOES, type CaminhoAvaliacao } from "./avaliacoes";
import { Layout } from "./componentes/Layout";
import { Contatos } from "./paginas/Contatos";
import { Farmacia, FarmaciaPaciente } from "./paginas/Farmacia";
import { Inicio } from "./paginas/Inicio";
import { Login } from "./paginas/Login";
import { Pacientes } from "./paginas/Pacientes";
import { Prontuario } from "./paginas/Prontuario";
import { AbaAvaliacaoClinica } from "./paginas/prontuario/AbaAvaliacaoClinica";
import { AbaDiagnostico } from "./paginas/prontuario/AbaDiagnostico";
import { AbaMultidisciplinar } from "./paginas/prontuario/AbaMultidisciplinar";
import { AbaNeurologica } from "./paginas/prontuario/AbaNeurologica";
import { AbaVigilancia } from "./paginas/prontuario/AbaVigilancia";
import { Recepcao } from "./paginas/Recepcao";
import { SelecaoPaciente } from "./paginas/SelecaoPaciente";
import { TriagemEdicao } from "./paginas/TriagemEdicao";
import { TriagemNova } from "./paginas/TriagemNova";
import type { ISessao } from "./types";

/**
 * O Dashboard carrega os gráficos (Recharts, a maior dependência do projeto): vem em
 * pedaço separado, baixado só quando alguém abre a tela, para o balcão não esperar por ele.
 */
const Dashboard = lazy(() =>
  import("./paginas/Dashboard").then((modulo) => ({ default: modulo.Dashboard })),
);

/** Tela de cada avaliação — as mesmas abas do prontuário completo. */
const TELA_DA_AVALIACAO: Record<CaminhoAvaliacao, () => React.ReactNode> = {
  "avaliacao-clinica": AbaAvaliacaoClinica,
  neurologica: AbaNeurologica,
  diagnostico: AbaDiagnostico,
  multidisciplinar: AbaMultidisciplinar,
  vigilancia: AbaVigilancia,
};

/**
 * Todo login abre na tela de início.
 *
 * O `BrowserRouter` só existe com a sessão aberta: ao sair ele é desmontado, mas a URL
 * fica no navegador, e no login seguinte ele remontaria lendo essa URL — reabrindo a
 * última tela (possivelmente o prontuário do paciente do usuário anterior). Trocar a
 * URL antes de montá-lo faz o novo turno começar sempre em `/`. `replaceState` evita
 * que o "voltar" do navegador leve de novo à tela antiga.
 */
function irParaInicio() {
  window.history.replaceState(null, "", "/");
}

function Centralizado({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 text-slate-600">
      {children}
    </div>
  );
}

export default function App() {
  const cliente = useQueryClient();
  const consulta = useQuery({
    queryKey: ["sessao"],
    queryFn: apiSessao.atual,
    retry: false,
  });

  if (consulta.isPending) {
    return <Centralizado>Carregando…</Centralizado>;
  }

  if (consulta.isError) {
    return (
      <Centralizado>
        <div role="alert" className="max-w-md text-center">
          <p className="font-medium text-red-800">Não foi possível falar com o servidor.</p>
          <p className="mt-1 text-sm">
            {/* A dica do localhost só faz sentido para quem desenvolve; o testador da
                versão de testes não tem backend local. */}
            {import.meta.env.DEV ? (
              <>
                Confirme que o backend está no ar em <code>localhost:8000</code>.
              </>
            ) : (
              "Tente de novo em alguns minutos. Se continuar, avise a equipe de desenvolvimento."
            )}
          </p>
        </div>
      </Centralizado>
    );
  }

  const sessao = consulta.data;

  /**
   * Volta ao login sem recarregar a página.
   *
   * `cliente.clear()` não serve: apaga o cache sem notificar o `useQuery` acima, que
   * continua segurando a sessão autenticada. Gravar a sessão deslogada re-renderiza
   * o App; o resto do cache é descartado para o próximo usuário não ver dados do anterior.
   */
  function aoSair() {
    irParaInicio();
    cliente.setQueryData<ISessao>(["sessao"], {
      autenticado: false,
      usuario: null,
      perfis: [],
    });
    cliente.removeQueries({ predicate: (q) => q.queryKey[0] !== "sessao" });
  }

  if (!sessao.autenticado) {
    return (
      <Login
        aoEntrar={(nova: ISessao) => {
          irParaInicio();
          cliente.setQueryData(["sessao"], nova);
        }}
      />
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          element={<Layout sessao={sessao} aoSair={aoSair} />}
        >
          <Route index element={<Inicio sessao={sessao} />} />
          <Route
            path="dashboard"
            element={
              <Suspense fallback={<p className="text-slate-500">Carregando o dashboard…</p>}>
                <Dashboard />
              </Suspense>
            }
          />
          <Route path="recepcao" element={<Recepcao />} />
          <Route path="recepcao/nova" element={<TriagemNova />} />
          <Route path="recepcao/:id" element={<TriagemEdicao />} />
          <Route path="farmacia" element={<Farmacia />} />
          <Route path="farmacia/:id" element={<FarmaciaPaciente />} />
          <Route path="pacientes" element={<Pacientes />} />
          <Route path="contatos" element={<Contatos />} />
          <Route path="pacientes/:id" element={<Prontuario />}>
            <Route index element={<AbaAvaliacaoClinica />} />
            <Route path="neurologica" element={<AbaNeurologica />} />
            <Route path="diagnostico" element={<AbaDiagnostico />} />
            <Route path="multidisciplinar" element={<AbaMultidisciplinar />} />
            <Route path="vigilancia" element={<AbaVigilancia />} />
          </Route>
          {AVALIACOES.map(({ caminho }) => {
            const Tela = TELA_DA_AVALIACAO[caminho];
            return [
              <Route
                key={caminho}
                path={caminho}
                element={<SelecaoPaciente key={caminho} caminho={caminho} />}
              />,
              <Route
                key={`${caminho}/:id`}
                path={`${caminho}/:id`}
                element={<Prontuario key={caminho} avaliacao={caminho} />}
              >
                <Route index element={<Tela />} />
              </Route>,
            ];
          })}
          <Route
            path="*"
            element={<p className="text-slate-500">Tela ainda não construída.</p>}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
