/**
 * Raiz da aplicação.
 *
 * Decide entre login e sistema a partir da sessão, que é consultada uma vez no boot.
 * Essa chamada também é o que planta o cookie `csrftoken` no browser — por isso ela
 * acontece antes de qualquer tela, e não dentro do formulário de login.
 *
 * Toda aba nova começa no login, mesmo que o cookie ainda abra uma sessão
 * (`sessaoDestaAba`).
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
import { ProntuarioImpressao } from "./paginas/ProntuarioImpressao";
import { AbaAvaliacaoClinica } from "./paginas/prontuario/AbaAvaliacaoClinica";
import { AbaDiagnostico } from "./paginas/prontuario/AbaDiagnostico";
import { AbaMultidisciplinar } from "./paginas/prontuario/AbaMultidisciplinar";
import { AbaNeurologica } from "./paginas/prontuario/AbaNeurologica";
import { AbaVigilancia } from "./paginas/prontuario/AbaVigilancia";
import { Recepcao } from "./paginas/Recepcao";
import { SelecaoPaciente } from "./paginas/SelecaoPaciente";
import { PessoaEdicao, TriagemEdicao } from "./paginas/TriagemEdicao";
import { TriagemNova } from "./paginas/TriagemNova";
import {
  abaJaEntrou,
  irParaInicio,
  marcarEntradaNaAba,
  SESSAO_DESLOGADA,
  voltarAoLogin,
} from "./sessao";
import type { ISessao } from "./types";

/**
 * O Dashboard carrega os gráficos (Recharts, a maior dependência do projeto): vem em
 * pedaço separado, baixado só quando alguém abre a tela, para o balcão não esperar por ele.
 */
const Dashboard = lazy(() =>
  import("./paginas/Dashboard").then((modulo) => ({
    default: modulo.Dashboard,
  })),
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
 * A sessão como esta aba deve vê-la.
 *
 * Se o cookie ainda abre uma sessão, mas o login não foi feito nesta aba (aba nova ou
 * navegador reaberto), ela é de outra hora ou de outra pessoa: é encerrada no servidor
 * e a aba vai ao login. Encerrar, e não só esconder, faz a aba antiga também cair no
 * login na próxima requisição, em vez de seguir agindo em nome de quem entrar aqui.
 *
 * O GET vem antes do DELETE porque é ele que planta o `csrftoken` que o DELETE exige.
 */
async function sessaoDestaAba(): Promise<ISessao> {
  const atual = await apiSessao.atual();
  if (!atual.autenticado || abaJaEntrou()) return atual;
  try {
    await apiSessao.sair();
  } catch {
    // A tela vai ao login do mesmo jeito, e o próximo login substitui a sessão.
  }
  return SESSAO_DESLOGADA;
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
    queryFn: sessaoDestaAba,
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

  if (!sessao.autenticado) {
    return (
      <Login
        aoEntrar={(nova: ISessao) => {
          marcarEntradaNaAba();
          irParaInicio();
          cliente.setQueryData(["sessao"], nova);
        }}
      />
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="pacientes/:id/imprimir" element={<ProntuarioImpressao />} />
        <Route element={<Layout sessao={sessao} aoSair={() => voltarAoLogin(cliente)} />}>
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
          <Route path="pacientes/:id/editar" element={<PessoaEdicao />} />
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
          <Route path="*" element={<p className="text-slate-500">Tela ainda não construída.</p>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
