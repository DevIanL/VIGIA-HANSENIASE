import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ErroApi } from "./api/cliente";
import App from "./App";
import { BarreiraDeErros } from "./componentes/BarreiraDeErros";
import "./index.css";

const cliente = new QueryClient({
  defaultOptions: {
    queries: {
      // Repetir uma requisição recusada por falta de sessão só atrasa a tela de
      // login: 401 e 403 não melhoram com insistência.
      retry: (tentativas, erro) =>
        !(erro instanceof ErroApi && erro.naoAutenticado) && tentativas < 2,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      {/* Erro de renderização vira aviso na tela e linha em logs/erros_frontend.log. */}
      <BarreiraDeErros>
        <App />
      </BarreiraDeErros>
    </QueryClientProvider>
  </StrictMode>,
);
