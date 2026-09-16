/**
 * Raiz da aplicação.
 *
 * Decide entre login e sistema a partir da sessão, que é consultada uma vez no boot.
 * Essa chamada também é o que planta o cookie `csrftoken` no browser — por isso ela
 * acontece antes de qualquer tela, e não dentro do formulário de login.
 */

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { sessao as apiSessao } from "./api/recursos";
import { Layout } from "./componentes/Layout";
import { Dashboard } from "./paginas/Dashboard";
import { Farmacia } from "./paginas/Farmacia";
import { Login } from "./paginas/Login";
import { Pacientes } from "./paginas/Pacientes";
import { Prontuario } from "./paginas/Prontuario";
import { AbaAvaliacaoClinica } from "./paginas/prontuario/AbaAvaliacaoClinica";
import { AbaDiagnostico } from "./paginas/prontuario/AbaDiagnostico";
import { AbaMultidisciplinar } from "./paginas/prontuario/AbaMultidisciplinar";
import { AbaNeurologica } from "./paginas/prontuario/AbaNeurologica";
import { AbaVigilancia } from "./paginas/prontuario/AbaVigilancia";
import { Recepcao } from "./paginas/Recepcao";
import { TriagemEdicao } from "./paginas/TriagemEdicao";
import { TriagemNova } from "./paginas/TriagemNova";
import type { ISessao } from "./types";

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
            Confirme que o backend está no ar em <code>localhost:8000</code>.
          </p>
        </div>
      </Centralizado>
    );
  }

  const sessao = consulta.data;

  if (!sessao.autenticado) {
    return (
      <Login aoEntrar={(nova: ISessao) => cliente.setQueryData(["sessao"], nova)} />
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          element={<Layout sessao={sessao} aoSair={() => cliente.clear()} />}
        >
          <Route index element={<Dashboard />} />
          <Route path="recepcao" element={<Recepcao />} />
          <Route path="recepcao/nova" element={<TriagemNova />} />
          <Route path="recepcao/:id" element={<TriagemEdicao />} />
          <Route path="farmacia" element={<Farmacia />} />
          <Route path="pacientes" element={<Pacientes />} />
          <Route path="pacientes/:id" element={<Prontuario />}>
            <Route index element={<AbaAvaliacaoClinica />} />
            <Route path="neurologica" element={<AbaNeurologica />} />
            <Route path="diagnostico" element={<AbaDiagnostico />} />
            <Route path="multidisciplinar" element={<AbaMultidisciplinar />} />
            <Route path="vigilancia" element={<AbaVigilancia />} />
          </Route>
          <Route
            path="*"
            element={<p className="text-slate-500">Tela ainda não construída.</p>}
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
