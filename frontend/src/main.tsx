import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ErroApi } from "./api/cliente";
import App from "./App";
import { BarreiraDeErros } from "./componentes/BarreiraDeErros";
import "./index.css";
import { voltarAoLogin } from "./sessao";

/**
 * Sessão encerrada no meio do uso (outra aba abriu o sistema, ou o servidor a
 * derrubou): a tela inteira volta ao login, em vez de cada tela mostrar "Sessão
 * expirada" e deixar o prontuário aberto. 403 aqui só significa falta de sessão, CSRF
 * ou conta sem banco; a recusa da farmácia é 400.
 */
function aoFalhar(erro: unknown): void {
  if (erro instanceof ErroApi && erro.naoAutenticado) voltarAoLogin(cliente);
}

const cliente = new QueryClient({
  queryCache: new QueryCache({ onError: aoFalhar }),
  mutationCache: new MutationCache({ onError: aoFalhar }),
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
