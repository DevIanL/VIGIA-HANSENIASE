/**
 * Endpoints da API, tipados um a um.
 *
 * Cada função amarra um caminho ao tipo que ele devolve. Em troca, nenhuma tela
 * precisa escrever URL à mão nem afirmar tipo com `as`: errar o recurso ou o
 * formato vira erro de compilação.
 */

import { api, comParametros } from "./cliente";
import type {
  IInvestigacaoLaboratorial,
  IMonitoramentoContato,
  IPaginado,
  IPainelAlertas,
  IPessoa,
  ISessao,
} from "../types";

/* ---------------------------------------------------------------- Sessão */

export const sessao = {
  atual: (): Promise<ISessao> => api.buscar<ISessao>("/sessao/"),
  entrar: (usuario: string, senha: string): Promise<ISessao> =>
    api.criar<ISessao>("/sessao/", { usuario, senha }),
  sair: (): Promise<void> => api.remover("/sessao/"),
};

/* ---------------------------------------------------------------- Alertas */

/** Painel de atrasos da PQT, já ordenado por criticidade pelo backend. */
export const obterPainelAlertas = (): Promise<IPainelAlertas> =>
  api.buscar<IPainelAlertas>("/alertas/pqt/");

/* ------------------------------------------------------------- Listagens */

export const listarPessoas = (
  parametros?: Record<string, string | number | boolean | undefined>,
): Promise<IPaginado<IPessoa>> =>
  api.buscar<IPaginado<IPessoa>>(comParametros("/pessoas/", parametros));

/** Exames ainda sem laudo — alimentam o cartão de pendências do dashboard. */
export const listarExamesPendentes = (): Promise<IPaginado<IInvestigacaoLaboratorial>> =>
  api.buscar<IPaginado<IInvestigacaoLaboratorial>>(
    comParametros("/investigacoes-laboratoriais/", { status: "SOLICITADO" }),
  );

/**
 * Contatos monitorados que relataram sintoma.
 *
 * É o gatilho que os devolve para a triagem: teste rápido reagente sozinho não
 * converte ninguém em paciente, sintoma clínico sim.
 */
export const listarContatosComSintomas = (): Promise<IPaginado<IMonitoramentoContato>> =>
  api.buscar<IPaginado<IMonitoramentoContato>>(
    comParametros("/monitoramentos-contato/", { apresentou_sintomas: true }),
  );
