/**
 * Sessão do profissional no navegador.
 *
 * - Apresentação do usuário logado, compartilhada pelo painel lateral e pela tela de início.
 * - A sessão vale **por aba**: o login feito numa aba não abre o sistema em outra, nem
 *   depois que a aba é fechada (ver `abaJaEntrou`).
 * - Uma rotina só de volta ao login (`voltarAoLogin`), usada pelo botão Sair e pelo
 *   tratamento global de 401/403 do `main.tsx`.
 */

import type { QueryClient } from "@tanstack/react-query";

import type { ISessao } from "./types";

export type SessaoAutenticada = Extract<ISessao, { autenticado: true }>;

export const SESSAO_DESLOGADA: Extract<ISessao, { autenticado: false }> = {
  autenticado: false,
  usuario: null,
  perfis: [],
};

/** `"Médico, Enfermagem"`, ou o motivo de não haver perfil. */
export function rotuloDosPerfis(sessao: SessaoAutenticada): string {
  if (sessao.perfis.length > 0) return sessao.perfis.join(", ");
  return sessao.e_administrador ? "Administrador" : "Sem perfil atribuído";
}

/**
 * Marca de que o login foi feito nesta aba.
 *
 * O cookie de sessão é do navegador inteiro e sobrevive ao fechamento da aba: sem esta
 * marca, quem abrisse o sistema depois entraria na conta do último profissional que
 * logou naquele computador — e a auditoria poria as ações dele no nome do outro. O
 * `sessionStorage` é da aba (sobrevive ao F5 e morre com ela), então toda aba nova
 * começa sem a marca e vai ao login.
 */
const MARCA_DA_ABA = "vigia.login-nesta-aba";

export function abaJaEntrou(): boolean {
  try {
    return window.sessionStorage.getItem(MARCA_DA_ABA) === "1";
  } catch {
    // Storage bloqueado: sem como lembrar o login, a aba vale como nova e pede login.
    return false;
  }
}

export function marcarEntradaNaAba(): void {
  try {
    window.sessionStorage.setItem(MARCA_DA_ABA, "1");
  } catch {
    // Storage bloqueado: o login vale até o próximo F5, que volta a pedi-lo.
  }
}

function esquecerEntradaNaAba(): void {
  try {
    window.sessionStorage.removeItem(MARCA_DA_ABA);
  } catch {
    // Storage bloqueado: não havia marca para apagar.
  }
}

/**
 * Todo login abre na tela de início.
 *
 * O `BrowserRouter` só existe com a sessão aberta: ao sair ele é desmontado, mas a URL
 * fica no navegador, e no login seguinte ele remontaria lendo essa URL — reabrindo a
 * última tela (possivelmente o prontuário do paciente do usuário anterior). Trocar a
 * URL antes de montá-lo faz o novo turno começar sempre em `/`. `replaceState` evita
 * que o "voltar" do navegador leve de novo à tela antiga.
 */
export function irParaInicio(): void {
  window.history.replaceState(null, "", "/");
}

/**
 * Volta ao login sem recarregar a página.
 *
 * `cliente.clear()` não serve: apaga o cache sem notificar o `useQuery` do `App`, que
 * continua segurando a sessão autenticada. Gravar a sessão deslogada re-renderiza
 * o App; o resto do cache é descartado para o próximo usuário não ver dados do anterior.
 */
export function voltarAoLogin(cliente: QueryClient): void {
  esquecerEntradaNaAba();
  irParaInicio();
  cliente.setQueryData<ISessao>(["sessao"], SESSAO_DESLOGADA);
  cliente.removeQueries({ predicate: (q) => q.queryKey[0] !== "sessao" });
}
