/**
 * Aparência de cada nível de criticidade.
 *
 * Fica fora do arquivo de componente porque o fast refresh do React exige que um
 * módulo de componente exporte só componentes — e porque estas classes serão
 * reaproveitadas pelas telas de farmácia e vigilância nas próximas tarefas.
 *
 * **A cor nunca aparece sozinha.** Cada nível traz um símbolo além do fundo
 * colorido: num sistema clínico, um profissional daltônico precisa ler a fila com a
 * mesma segurança que os demais, e a cor ainda se perde numa impressão em preto e
 * branco.
 *
 * Os limiares que produzem cada situação vivem em `classificar_retorno`, no
 * backend. Aqui só traduzimos o valor que já chegou decidido.
 */

import type { SituacaoAlerta } from "./types";

export interface IEstiloSeveridade {
  /** Classes da etiqueta arredondada. */
  etiqueta: string;
  /** Faixa lateral e fundo da linha na tabela. */
  linha: string;
  /** Marca visual redundante à cor. */
  simbolo: string;
}

export const ESTILOS_SEVERIDADE: Record<SituacaoAlerta, IEstiloSeveridade> = {
  VERMELHO: {
    etiqueta: "bg-red-600 text-white",
    linha: "border-l-4 border-red-600 bg-red-50/60",
    simbolo: "▲",
  },
  AMARELO: {
    etiqueta: "bg-amber-500 text-white",
    linha: "border-l-4 border-amber-500 bg-amber-50/60",
    simbolo: "●",
  },
  EM_DIA: {
    etiqueta: "bg-slate-500 text-white",
    linha: "border-l-4 border-slate-300",
    simbolo: "■",
  },
};

export function estiloDaLinha(situacao: SituacaoAlerta): string {
  return ESTILOS_SEVERIDADE[situacao].linha;
}
