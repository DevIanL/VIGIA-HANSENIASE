/**
 * Avaliações que aparecem como abas principais do painel lateral.
 *
 * Lista única lida pelo painel (`Layout`) e pelas rotas (`App`): uma avaliação
 * acrescentada aqui ganha aba e rota juntas, sem as duas divergirem.
 */

export const AVALIACOES = [
  { caminho: "avaliacao-clinica", rotulo: "Avaliação clínica" },
  { caminho: "neurologica", rotulo: "Neurológica (ANS)" },
  { caminho: "diagnostico", rotulo: "Diagnóstico (SINAN)" },
  { caminho: "multidisciplinar", rotulo: "Multidisciplinar" },
  { caminho: "vigilancia", rotulo: "Vigilância" },
] as const;

export type CaminhoAvaliacao = (typeof AVALIACOES)[number]["caminho"];
