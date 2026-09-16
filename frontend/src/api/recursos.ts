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
  IAtendimentoMultidisciplinar,
  IAvaliacaoClinica,
  IAvaliacaoNeurologica,
  IConfirmacaoDiagnostico,
  IDecisaoDispensacao,
  IEstruturaANS,
  IEstruturaMultidisciplinar,
  ILesao,
  IPessoa,
  IRegistroDose,
  ISessao,
  IValidacaoPlanejamentoFamiliar,
  ITriagem,
  IUnidadeSaude,
  PayloadAtendimentoMultidisciplinar,
  PayloadAvaliacaoClinica,
  PayloadAvaliacaoNeurologica,
  PayloadConfirmacaoDiagnostico,
  PayloadLesao,
  PayloadPessoa,
  PayloadRegistroDose,
  PayloadTriagem,
  PayloadValidacaoPlanejamentoFamiliar,
  UUID,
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

/* ----------------------------------------------------- Cadastro e triagem */

export const listarUnidades = (): Promise<IPaginado<IUnidadeSaude>> =>
  api.buscar<IPaginado<IUnidadeSaude>>(comParametros("/unidades-saude/", { ordering: "nome_unidade" }));

export const obterPessoa = (id: UUID): Promise<IPessoa> =>
  api.buscar<IPessoa>(`/pessoas/${id}/`);

export const criarPessoa = (dados: PayloadPessoa): Promise<IPessoa> =>
  api.criar<IPessoa>("/pessoas/", dados);

export const atualizarPessoa = (id: UUID, dados: Partial<PayloadPessoa>): Promise<IPessoa> =>
  api.atualizar<IPessoa>(`/pessoas/${id}/`, dados);

export const listarTriagens = (
  parametros?: Record<string, string | number | boolean | undefined>,
): Promise<IPaginado<ITriagem>> =>
  api.buscar<IPaginado<ITriagem>>(comParametros("/triagens/", parametros));

export const obterTriagem = (id: UUID): Promise<ITriagem> =>
  api.buscar<ITriagem>(`/triagens/${id}/`);

export const criarTriagem = (dados: PayloadTriagem): Promise<ITriagem> =>
  api.criar<ITriagem>("/triagens/", dados);

export const atualizarTriagem = (
  id: UUID,
  dados: Partial<PayloadTriagem>,
): Promise<ITriagem> => api.atualizar<ITriagem>(`/triagens/${id}/`, dados);

/* ------------------------------------------- Prontuário: avaliação e lesões */

export const listarAvaliacoesClinicas = (
  pessoa: UUID,
): Promise<IPaginado<IAvaliacaoClinica>> =>
  api.buscar<IPaginado<IAvaliacaoClinica>>(
    comParametros("/avaliacoes-clinicas/", {
      pessoa,
      ordering: "-data_hora_avaliacao_clinica",
    }),
  );

export const criarAvaliacaoClinica = (
  dados: PayloadAvaliacaoClinica,
): Promise<IAvaliacaoClinica> =>
  api.criar<IAvaliacaoClinica>("/avaliacoes-clinicas/", dados);

export const atualizarAvaliacaoClinica = (
  id: UUID,
  dados: Partial<PayloadAvaliacaoClinica>,
): Promise<IAvaliacaoClinica> =>
  api.atualizar<IAvaliacaoClinica>(`/avaliacoes-clinicas/${id}/`, dados);

export const listarLesoes = (avaliacao: UUID): Promise<IPaginado<ILesao>> =>
  api.buscar<IPaginado<ILesao>>(
    comParametros("/lesoes/", { avaliacao_clinica: avaliacao }),
  );

export const criarLesao = (dados: PayloadLesao): Promise<ILesao> =>
  api.criar<ILesao>("/lesoes/", dados);

export const atualizarLesao = (id: UUID, dados: Partial<PayloadLesao>): Promise<ILesao> =>
  api.atualizar<ILesao>(`/lesoes/${id}/`, dados);

export const removerLesao = (id: UUID): Promise<void> => api.remover(`/lesoes/${id}/`);

/* ------------------------------------ Avaliação Neurológica Simplificada (ANS) */

/**
 * Desenho da ficha, servido pelo mesmo módulo que calcula o GIF.
 *
 * O formulário é montado a partir daqui em vez de repetir as listas de nervos,
 * músculos e pontos em TypeScript — é o que impede a tela e o cálculo de divergirem.
 */
export const obterEstruturaANS = (): Promise<IEstruturaANS> =>
  api.buscar<IEstruturaANS>("/ans/estrutura/");

export const listarAvaliacoesNeurologicas = (
  pessoa: UUID,
): Promise<IPaginado<IAvaliacaoNeurologica>> =>
  api.buscar<IPaginado<IAvaliacaoNeurologica>>(
    comParametros("/avaliacoes-neurologicas/", {
      pessoa,
      ordering: "-data_hora_avaliacao_neurologica",
    }),
  );

export const criarAvaliacaoNeurologica = (
  dados: PayloadAvaliacaoNeurologica,
): Promise<IAvaliacaoNeurologica> =>
  api.criar<IAvaliacaoNeurologica>("/avaliacoes-neurologicas/", dados);

export const atualizarAvaliacaoNeurologica = (
  id: UUID,
  dados: Partial<PayloadAvaliacaoNeurologica>,
): Promise<IAvaliacaoNeurologica> =>
  api.atualizar<IAvaliacaoNeurologica>(`/avaliacoes-neurologicas/${id}/`, dados);

/* ------------------------------------------- Confirmação de diagnóstico (SINAN) */

export const listarConfirmacoes = (
  pessoa: UUID,
): Promise<IPaginado<IConfirmacaoDiagnostico>> =>
  api.buscar<IPaginado<IConfirmacaoDiagnostico>>(
    comParametros("/confirmacoes-diagnostico/", { pessoa, ordering: "-data_notificacao" }),
  );

export const criarConfirmacao = (
  dados: PayloadConfirmacaoDiagnostico,
): Promise<IConfirmacaoDiagnostico> =>
  api.criar<IConfirmacaoDiagnostico>("/confirmacoes-diagnostico/", dados);

export const atualizarConfirmacao = (
  id: UUID,
  dados: Partial<PayloadConfirmacaoDiagnostico>,
): Promise<IConfirmacaoDiagnostico> =>
  api.atualizar<IConfirmacaoDiagnostico>(`/confirmacoes-diagnostico/${id}/`, dados);

/* ------------------------------------------------ Atendimentos multidisciplinares */

export const obterEstruturaMultidisciplinar = (): Promise<IEstruturaMultidisciplinar> =>
  api.buscar<IEstruturaMultidisciplinar>("/multidisciplinar/estrutura/");

export const listarAtendimentosMultidisciplinares = (
  pessoa: UUID,
): Promise<IPaginado<IAtendimentoMultidisciplinar>> =>
  api.buscar<IPaginado<IAtendimentoMultidisciplinar>>(
    comParametros("/atendimentos-multidisciplinares/", {
      pessoa,
      ordering: "-data_atendimento",
    }),
  );

export const criarAtendimentoMultidisciplinar = (
  dados: PayloadAtendimentoMultidisciplinar,
): Promise<IAtendimentoMultidisciplinar> =>
  api.criar<IAtendimentoMultidisciplinar>("/atendimentos-multidisciplinares/", dados);

export const atualizarAtendimentoMultidisciplinar = (
  id: UUID,
  dados: Partial<PayloadAtendimentoMultidisciplinar>,
): Promise<IAtendimentoMultidisciplinar> =>
  api.atualizar<IAtendimentoMultidisciplinar>(
    `/atendimentos-multidisciplinares/${id}/`,
    dados,
  );

/* ------------------------------------------------------ Farmácia protegida */

/** Consulta a decisão antes de mostrar o formulário. Ver `IDecisaoDispensacao`. */
export const consultarDispensacao = (
  pessoa: UUID,
  mes?: string,
): Promise<IDecisaoDispensacao> =>
  api.buscar<IDecisaoDispensacao>(
    comParametros("/farmacia/dispensacao/", { pessoa, mes }),
  );

export const listarDoses = (confirmacao: UUID): Promise<IPaginado<IRegistroDose>> =>
  api.buscar<IPaginado<IRegistroDose>>(
    comParametros("/registros-doses/", { confirmacao, ordering: "numero_dose" }),
  );

export const registrarDose = (dados: PayloadRegistroDose): Promise<IRegistroDose> =>
  api.criar<IRegistroDose>("/registros-doses/", dados);

export const listarValidacoesPlanejamento = (
  pessoa: UUID,
): Promise<IPaginado<IValidacaoPlanejamentoFamiliar>> =>
  api.buscar<IPaginado<IValidacaoPlanejamentoFamiliar>>(
    comParametros("/validacoes-planejamento-familiar/", {
      pessoa,
      ordering: "-mes_referencia",
    }),
  );

export const registrarValidacaoPlanejamento = (
  dados: PayloadValidacaoPlanejamentoFamiliar,
): Promise<IValidacaoPlanejamentoFamiliar> =>
  api.criar<IValidacaoPlanejamentoFamiliar>("/validacoes-planejamento-familiar/", dados);

export const atualizarValidacaoPlanejamento = (
  id: UUID,
  dados: Partial<PayloadValidacaoPlanejamentoFamiliar>,
): Promise<IValidacaoPlanejamentoFamiliar> =>
  api.atualizar<IValidacaoPlanejamentoFamiliar>(
    `/validacoes-planejamento-familiar/${id}/`,
    dados,
  );
