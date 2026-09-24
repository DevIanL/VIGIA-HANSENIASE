/**
 * Apresentação do usuário logado, compartilhada pelo painel lateral e pela tela de início.
 */

import type { ISessao } from "./types";

export type SessaoAutenticada = Extract<ISessao, { autenticado: true }>;

/** `"Médico, Enfermagem"`, ou o motivo de não haver perfil. */
export function rotuloDosPerfis(sessao: SessaoAutenticada): string {
  if (sessao.perfis.length > 0) return sessao.perfis.join(", ");
  return sessao.e_administrador ? "Administrador" : "Sem perfil atribuído";
}
