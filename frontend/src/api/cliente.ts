/**
 * Cliente HTTP do VigiaHanseníase.
 *
 * Camada fina sobre `fetch` que resolve três coisas uma vez só, em vez de espalhá-las
 * por cada tela:
 *
 * 1. **Cookie de sessão.** Todo pedido vai com `credentials: "same-origin"`; a API
 *    roda sob `IsAuthenticated` e sem o cookie devolve 403.
 * 2. **CSRF.** Escritas levam o cabeçalho `X-CSRFToken` lido do cookie que o
 *    `GET /api/sessao/` planta.
 * 3. **Erro tipado.** Falha vira `ErroApi` com status e corpo, para a tela conseguir
 *    distinguir "não autenticado" de "campo inválido" sem inspecionar strings.
 */

import type { IErroValidacao } from "../types";

const BASE = "/api";

/** Falha de requisição com o status e o corpo preservados. */
export class ErroApi extends Error {
  readonly status: number;
  readonly corpo: unknown;

  constructor(status: number, corpo: unknown, mensagem: string) {
    super(mensagem);
    this.name = "ErroApi";
    this.status = status;
    this.corpo = corpo;
  }

  /** Sessão ausente ou expirada: a tela deve mandar o profissional entrar de novo. */
  get naoAutenticado(): boolean {
    return this.status === 401 || this.status === 403;
  }

  /** Erros por campo, quando o backend recusou a validação (400). */
  get errosDeCampo(): IErroValidacao | null {
    if (this.status !== 400 || typeof this.corpo !== "object" || this.corpo === null) {
      return null;
    }
    return this.corpo as IErroValidacao;
  }
}

function lerCookie(nome: string): string | null {
  const alvo = `${nome}=`;
  for (const parte of document.cookie.split(";")) {
    const item = parte.trim();
    if (item.startsWith(alvo)) return decodeURIComponent(item.slice(alvo.length));
  }
  return null;
}

/** Monta a querystring ignorando valores vazios, nulos ou indefinidos. */
export function comParametros(
  caminho: string,
  parametros?: Record<string, string | number | boolean | undefined | null>,
): string {
  if (!parametros) return caminho;
  const busca = new URLSearchParams();
  for (const [chave, valor] of Object.entries(parametros)) {
    if (valor === undefined || valor === null || valor === "") continue;
    busca.set(chave, String(valor));
  }
  const query = busca.toString();
  return query ? `${caminho}?${query}` : caminho;
}

async function requisitar<T>(
  metodo: string,
  caminho: string,
  corpo?: unknown,
): Promise<T> {
  const cabecalhos: Record<string, string> = { Accept: "application/json" };
  if (corpo !== undefined) cabecalhos["Content-Type"] = "application/json";

  if (metodo !== "GET" && metodo !== "HEAD") {
    const token = lerCookie("csrftoken");
    if (token) cabecalhos["X-CSRFToken"] = token;
  }

  const resposta = await fetch(`${BASE}${caminho}`, {
    method: metodo,
    headers: cabecalhos,
    credentials: "same-origin",
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });

  if (resposta.status === 204) return undefined as T;

  const tipo = resposta.headers.get("content-type") ?? "";
  const dados: unknown = tipo.includes("application/json")
    ? await resposta.json()
    : await resposta.text();

  if (!resposta.ok) {
    throw new ErroApi(resposta.status, dados, mensagemDeErro(resposta.status, dados));
  }
  return dados as T;
}

function mensagemDeErro(status: number, corpo: unknown): string {
  if (typeof corpo === "object" && corpo !== null && "detail" in corpo) {
    const detalhe = (corpo as { detail: unknown }).detail;
    if (typeof detalhe === "string") return detalhe;
  }
  if (status === 401 || status === 403) return "Sessão expirada. Entre novamente.";
  if (status >= 500) return "O servidor falhou ao responder. Tente novamente.";
  return `Falha na requisição (HTTP ${status}).`;
}

export const api = {
  buscar: <T>(caminho: string): Promise<T> => requisitar<T>("GET", caminho),
  criar: <T>(caminho: string, corpo: unknown): Promise<T> =>
    requisitar<T>("POST", caminho, corpo),
  atualizar: <T>(caminho: string, corpo: unknown): Promise<T> =>
    requisitar<T>("PATCH", caminho, corpo),
  substituir: <T>(caminho: string, corpo: unknown): Promise<T> =>
    requisitar<T>("PUT", caminho, corpo),
  remover: (caminho: string): Promise<void> => requisitar<void>("DELETE", caminho),
};
