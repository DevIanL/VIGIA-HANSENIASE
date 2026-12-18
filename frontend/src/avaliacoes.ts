/**
 * Módulos que aparecem como abas principais do painel lateral.
 *
 * Lista única lida pelo painel (`Layout`), pelas rotas (`App`) e pelas telas de entrada
 * de cada módulo: uma avaliação acrescentada aqui ganha aba, rota, cor e recorte
 * juntos, sem os lugares divergirem.
 *
 * As classes de cor são escritas por extenso de propósito: o Tailwind v3 só gera a
 * classe que encontra literal no código-fonte — `bg-${cor}-50` sumiria do CSS.
 */

import type { StatusGeral } from "./types";

/** Classes de cor de um módulo — cabeçalho, ícone, destaque e item ativo do menu. */
export interface CoresModulo {
  faixa: string;
  icone: string;
  titulo: string;
  menuAtivo: string;
}

export interface Modulo {
  rotulo: string;
  descricao: string;
  /** O que o sistema deriva sozinho nesse módulo — o que a equipe não digita. */
  calcula?: string;
  /** Situações que a lista mostra ao abrir. Vazio = todas. */
  statusPadrao: readonly StatusGeral[];
  cores: CoresModulo;
}

export const MODULO_PACIENTES: Modulo = {
  rotulo: "Pacientes",
  descricao:
    "Consulte o prontuário de pacientes e casos suspeitos. Os demais contatos são acompanhados na aba Contatos.",
  calcula: "a situação de cada pessoa, derivada das fichas SINAN e da vigilância.",
  statusPadrao: [],
  cores: {
    faixa: "border-teal-200 bg-teal-50",
    icone: "bg-teal-600 text-white",
    titulo: "text-teal-900",
    menuAtivo: "bg-teal-50 text-teal-800",
  },
};

export const AVALIACOES = [
  {
    caminho: "avaliacao-clinica",
    rotulo: "Avaliação clínica",
    descricao:
      "Exame dermatológico com o mapa corporal: cada lesão com tipo, cor, prurido, perda de pelos e as três sensibilidades.",
    statusPadrao: ["SUSPEITO", "EM_TRATAMENTO"],
    cores: {
      faixa: "border-rose-200 bg-rose-50",
      icone: "bg-rose-600 text-white",
      titulo: "text-rose-900",
      menuAtivo: "bg-rose-50 text-rose-800",
    },
  },
  {
    caminho: "neurologica",
    rotulo: "Neurológica (ANS)",
    descricao:
      "Avaliação Neurológica Simplificada: força motora, palpação dos nervos e monofilamentos nas mãos e nos pés.",
    calcula: "o Grau de Incapacidade Física (0, 1 ou 2) sai dos achados — nunca é digitado.",
    statusPadrao: ["SUSPEITO", "EM_TRATAMENTO", "POS_ALTA"],
    cores: {
      faixa: "border-violet-200 bg-violet-50",
      icone: "bg-violet-600 text-white",
      titulo: "text-violet-900",
      menuAtivo: "bg-violet-50 text-violet-800",
    },
  },
  {
    caminho: "diagnostico",
    rotulo: "Diagnóstico (SINAN)",
    descricao:
      "Confirmação do diagnóstico espelhando a ficha de notificação do SINAN, e a alta ao fim do tratamento.",
    calcula: "a situação do paciente (em tratamento, pós-alta, abandono…) é derivada da ficha.",
    statusPadrao: ["SUSPEITO", "EM_TRATAMENTO"],
    cores: {
      faixa: "border-indigo-200 bg-indigo-50",
      icone: "bg-indigo-600 text-white",
      titulo: "text-indigo-900",
      menuAtivo: "bg-indigo-50 text-indigo-800",
    },
  },
  {
    caminho: "multidisciplinar",
    rotulo: "Multidisciplinar",
    descricao:
      "Acompanhamento de assistência social, psicologia e fisioterapia: vulnerabilidade, saúde mental e reabilitação.",
    calcula: "a renda per capita, a partir da composição familiar.",
    statusPadrao: ["EM_TRATAMENTO", "POS_ALTA"],
    cores: {
      faixa: "border-amber-200 bg-amber-50",
      icone: "bg-amber-500 text-white",
      titulo: "text-amber-900",
      menuAtivo: "bg-amber-50 text-amber-900",
    },
  },
  {
    caminho: "vigilancia",
    rotulo: "Vigilância",
    descricao:
      "Árvore de contatos domiciliares, reações hansênicas e controle de longo prazo após a alta.",
    calcula:
      "reação ou recidiva (pelo prazo de 5 anos da alta) e a conversão do contato — reagente vai a monitoramento, só sintoma leva à triagem.",
    statusPadrao: ["CONTATO", "MONITORAMENTO", "POS_ALTA"],
    cores: {
      faixa: "border-emerald-200 bg-emerald-50",
      icone: "bg-emerald-600 text-white",
      titulo: "text-emerald-900",
      menuAtivo: "bg-emerald-50 text-emerald-800",
    },
  },
] as const satisfies readonly (Modulo & { caminho: string })[];

export type CaminhoAvaliacao = (typeof AVALIACOES)[number]["caminho"];

export function moduloDaAvaliacao(caminho: CaminhoAvaliacao): Modulo {
  const modulo = AVALIACOES.find((a) => a.caminho === caminho);
  if (!modulo) throw new Error(`Avaliação desconhecida: ${caminho}`);
  return modulo;
}
