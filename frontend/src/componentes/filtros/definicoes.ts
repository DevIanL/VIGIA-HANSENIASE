/**
 * Filtros disponíveis nas tabelas com barra de filtros.
 *
 * Cada entrada diz qual parâmetro da API ela preenche — o mesmo nome vai para a
 * URL da tela, então um link copiado reabre exatamente o mesmo recorte. Os nomes
 * precisam existir no FilterSet do endpoint (`vigilancia/filtros.py`): o backend
 * recusa com 400 qualquer parâmetro que não conheça.
 */

import {
  RotuloClassificacaoOperacional,
  RotuloCor,
  RotuloDesfechoTriagem,
  RotuloEsquemaTerapeutico,
  RotuloFormaClinica,
  RotuloModoDeteccao,
  RotuloOrigemEncaminhamento,
  RotuloSexo,
  RotuloSituacaoAlerta,
  RotuloStatusGeral,
  opcoes,
  type IOpcao,
} from "../../types";

interface Base {
  chave: string;
  rotulo: string;
  /** Seção do menu "+ Filtro"; as seções aparecem na ordem da lista de definições. */
  grupo: string;
}

/** Várias escolhas de um domínio fechado; vira `param=A,B`. */
export interface FiltroMulti extends Base {
  tipo: "multi";
  parametro: string;
  opcoes: IOpcao<string>[];
}

/** Lista de unidades de saúde, carregada da API. */
export interface FiltroUnidade extends Base {
  tipo: "unidade";
  parametro: string;
}

/** Trecho de texto (busca parcial no backend). */
export interface FiltroTexto extends Base {
  tipo: "texto";
  parametro: string;
}

export interface FiltroBooleano extends Base {
  tipo: "booleano";
  parametro: string;
}

/** Mínimo e máximo, cada um opcional. */
export interface FiltroIntervalo extends Base {
  tipo: "intervalo-numero" | "intervalo-data";
  de: string;
  ate: string;
  /** Sufixo do chip, ex.: "anos". */
  unidade?: string;
}

export type DefinicaoFiltro =
  | FiltroMulti
  | FiltroUnidade
  | FiltroTexto
  | FiltroBooleano
  | FiltroIntervalo;

export const FILTROS_PESSOA: readonly DefinicaoFiltro[] = [
  {
    chave: "situacao",
    rotulo: "Situação",
    grupo: "Cadastro",
    tipo: "multi",
    parametro: "status_geral__in",
    opcoes: opcoes(RotuloStatusGeral),
  },
  {
    chave: "sexo",
    rotulo: "Sexo",
    grupo: "Cadastro",
    tipo: "multi",
    parametro: "sexo__in",
    opcoes: opcoes(RotuloSexo),
  },
  {
    chave: "idade",
    rotulo: "Idade",
    grupo: "Cadastro",
    tipo: "intervalo-numero",
    de: "idade_min",
    ate: "idade_max",
    unidade: "anos",
  },
  {
    chave: "cor",
    rotulo: "Cor/raça",
    grupo: "Cadastro",
    tipo: "multi",
    parametro: "cor__in",
    opcoes: opcoes(RotuloCor),
  },
  { chave: "gestante", rotulo: "Gestante", grupo: "Cadastro", tipo: "booleano", parametro: "gestante" },

  { chave: "unidade", rotulo: "Unidade", grupo: "Território", tipo: "unidade", parametro: "unidade__in" },
  { chave: "bairro", rotulo: "Bairro", grupo: "Território", tipo: "texto", parametro: "bairro" },
  { chave: "municipio", rotulo: "Município", grupo: "Território", tipo: "texto", parametro: "municipio" },
  {
    chave: "acs",
    rotulo: "ACS de referência",
    grupo: "Território",
    tipo: "texto",
    parametro: "acs_referencia",
  },

  {
    chave: "forma",
    rotulo: "Forma clínica",
    grupo: "Ficha SINAN atual",
    tipo: "multi",
    parametro: "forma_clinica__in",
    opcoes: opcoes(RotuloFormaClinica),
  },
  {
    chave: "classificacao",
    rotulo: "Classificação operacional",
    grupo: "Ficha SINAN atual",
    tipo: "multi",
    parametro: "classificacao_operacional__in",
    opcoes: opcoes(RotuloClassificacaoOperacional),
  },
  {
    chave: "esquema",
    rotulo: "Esquema terapêutico",
    grupo: "Ficha SINAN atual",
    tipo: "multi",
    parametro: "esquema_terapeutico__in",
    opcoes: opcoes(RotuloEsquemaTerapeutico),
  },
  {
    chave: "deteccao",
    rotulo: "Modo de detecção",
    grupo: "Ficha SINAN atual",
    tipo: "multi",
    parametro: "modo_deteccao__in",
    opcoes: opcoes(RotuloModoDeteccao),
  },

  {
    chave: "alerta",
    rotulo: "Retorno da PQT",
    grupo: "Tratamento",
    tipo: "multi",
    parametro: "alerta_pqt__in",
    opcoes: opcoes(RotuloSituacaoAlerta),
  },
  {
    chave: "notificacao",
    rotulo: "Notificação",
    grupo: "Tratamento",
    tipo: "intervalo-data",
    de: "notificacao_de",
    ate: "notificacao_ate",
  },
  { chave: "alta", rotulo: "Alta", grupo: "Tratamento", tipo: "intervalo-data", de: "alta_de", ate: "alta_ate" },
];

/** Fila da recepção — `FiltroTriagem`. */
export const FILTROS_TRIAGEM: readonly DefinicaoFiltro[] = [
  {
    chave: "data",
    rotulo: "Data do atendimento",
    grupo: "Atendimento",
    tipo: "intervalo-data",
    de: "data_hora_atendimento__date__gte",
    ate: "data_hora_atendimento__date__lte",
  },
  {
    chave: "desfecho",
    rotulo: "Desfecho",
    grupo: "Atendimento",
    tipo: "multi",
    parametro: "desfecho__in",
    opcoes: opcoes(RotuloDesfechoTriagem),
  },
  {
    chave: "origem",
    rotulo: "Origem",
    grupo: "Atendimento",
    tipo: "multi",
    parametro: "origem_encaminhamento__in",
    opcoes: opcoes(RotuloOrigemEncaminhamento),
  },
];

/** Parâmetros da URL/API que um filtro ocupa. */
export function parametrosDo(filtro: DefinicaoFiltro): string[] {
  return "de" in filtro ? [filtro.de, filtro.ate] : [filtro.parametro];
}

/** Seções do menu, na ordem em que aparecem na lista de definições. */
export function gruposDe(definicoes: readonly DefinicaoFiltro[]): string[] {
  return [...new Set(definicoes.map((f) => f.grupo))];
}
