/**
 * Conversões entre o cadastro da pessoa vindo da API e a ficha editada na tela.
 * Usadas pela Nova entrada, pela Editar entrada e pelo cadastro de contato da
 * Vigilância, junto de `FichaCadastral`.
 */

import {
  Cor,
  Escolaridade,
  EstadoCivil,
  Sexo,
  StatusGeral,
  type IPessoa,
  type PayloadPessoa,
} from "./types";

/** Ficha em branco. Tipada como `PayloadPessoa` para o compilador cobrar campo novo. */
export const PESSOA_EM_BRANCO: PayloadPessoa = {
  nome_completo: "",
  data_nascimento: "",
  cartao_sus: null,
  cpf: null,
  rg: "",
  telefone: "",
  sexo: Sexo.FEMININO,
  nome_mae: "",
  nome_pai: "",
  alergias_medicamentosas: null,
  descricao_alergias_medicamentosas: "",
  comorbidades: null,
  descricao_comorbidades: "",
  medicamentos_em_uso: null,
  descricao_medicamentos_em_uso: "",
  estado_civil: EstadoCivil.IGNORADO,
  cor: Cor.IGNORADA,
  escolaridade: Escolaridade.IGNORADO,
  endereco: "",
  bairro: "",
  municipio: "",
  ponto_referencia: "",
  // A triagem é quem decide o rumo; entra como suspeito e o desfecho ajusta.
  status_geral: StatusGeral.SUSPEITO,
  gestante: false,
  trimestre_gestacao: null,
  acs_referencia: "",
  unidade: "",
};

/** Copia do cadastro os campos que a ficha edita. */
export function fichaDaPessoa(p: IPessoa): PayloadPessoa {
  return {
    nome_completo: p.nome_completo,
    data_nascimento: p.data_nascimento,
    cartao_sus: p.cartao_sus,
    cpf: p.cpf,
    rg: p.rg,
    telefone: p.telefone,
    sexo: p.sexo,
    nome_mae: p.nome_mae,
    nome_pai: p.nome_pai,
    alergias_medicamentosas: p.alergias_medicamentosas,
    descricao_alergias_medicamentosas: p.descricao_alergias_medicamentosas,
    comorbidades: p.comorbidades,
    descricao_comorbidades: p.descricao_comorbidades,
    medicamentos_em_uso: p.medicamentos_em_uso,
    descricao_medicamentos_em_uso: p.descricao_medicamentos_em_uso,
    estado_civil: p.estado_civil,
    cor: p.cor,
    escolaridade: p.escolaridade,
    endereco: p.endereco,
    bairro: p.bairro,
    municipio: p.municipio,
    ponto_referencia: p.ponto_referencia,
    status_geral: p.status_geral,
    gestante: p.gestante,
    trimestre_gestacao: p.trimestre_gestacao,
    acs_referencia: p.acs_referencia,
    unidade: p.unidade,
  };
}

/**
 * Ficha de um contato novo: identificação em branco e a territorialização do
 * paciente índice. O contato domiciliar mora na mesma casa, e são endereço, UBS e
 * ACS que sustentam a busca ativa; a recepção só corrige quando for contato social.
 */
export function fichaDeContato(indice: IPessoa): PayloadPessoa {
  return {
    ...PESSOA_EM_BRANCO,
    endereco: indice.endereco,
    bairro: indice.bairro,
    municipio: indice.municipio,
    ponto_referencia: indice.ponto_referencia,
    unidade: indice.unidade,
    acs_referencia: indice.acs_referencia,
  };
}

/**
 * Ficha sem a situação, pronta para gravar.
 *
 * `status_geral` fica de fora: a situação é derivada pelo backend, nunca digitada.
 * Reenviar o valor carregado na tela poderia desfazer uma transição feita pelo
 * servidor nesse meio-tempo.
 */
export function semSituacao(ficha: PayloadPessoa): Omit<PayloadPessoa, "status_geral"> {
  const dados: Partial<PayloadPessoa> = { ...ficha };
  delete dados.status_geral;
  return dados as Omit<PayloadPessoa, "status_geral">;
}
