/**
 * Barreira de erros da aplicação (`.context/07`, regra 3.4).
 *
 * Um erro de renderização em qualquer tela derruba a árvore inteira do React: sem
 * esta barreira, o testador ficaria diante de uma página em branco, sem pista do que
 * aconteceu, e o desenvolvedor nunca saberia. Ela troca a tela por um aviso e manda
 * o relato a `POST /api/logs/frontend/`, que o grava em `logs/erros_frontend.log` com
 * a rota, a conta e o banco.
 *
 * É componente de classe porque o React 19 ainda só oferece `getDerivedStateFromError`
 * e `componentDidCatch` em classes.
 */

import { Component, type ErrorInfo, type ReactNode } from "react";

import { api } from "../api/cliente";

interface Estado {
  falhou: boolean;
}

export class BarreiraDeErros extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { falhou: false };

  static getDerivedStateFromError(): Estado {
    return { falhou: true };
  }

  componentDidCatch(erro: unknown, info: ErrorInfo): void {
    const comoErro = erro instanceof Error ? erro : new Error(String(erro));
    // Sem esperar nem insistir: se o próprio relato falhar (servidor fora, sessão
    // expirada), não há o que fazer além de não piorar a tela.
    api
      .criar<void>("/logs/frontend/", {
        mensagem: comoErro.message || comoErro.name,
        pilha: comoErro.stack ?? "",
        pilha_componentes: info.componentStack ?? "",
        rota: window.location.pathname,
      })
      .catch(() => undefined);
  }

  render(): ReactNode {
    return this.state.falhou ? <TelaDeErro /> : this.props.children;
  }
}

function TelaDeErro() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div role="alert" className="max-w-md rounded-xl bg-white p-6 text-center shadow">
        <h1 className="text-lg font-semibold text-slate-900">Algo deu errado nesta tela</h1>
        <p className="mt-2 text-sm text-slate-600">
          O erro é enviado automaticamente à equipe de desenvolvimento. Recarregue a página
          para continuar: o que já foi gravado não se perde.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Se puder, conte depois pelo botão <strong>Feedback</strong> o que você estava fazendo.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
          >
            Recarregar
          </button>
          <a
            href="/"
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            Ir para o início
          </a>
        </div>
      </div>
    </div>
  );
}
