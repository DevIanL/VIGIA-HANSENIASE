/**
 * Ícones de traço usados pelo painel lateral e pelos atalhos da tela de início.
 *
 * Vivem num módulo só para que o mesmo destino tenha o mesmo desenho nos dois lugares.
 */

import type { CaminhoAvaliacao } from "../avaliacoes";

/** Base dos ícones: traço de 20px na cor do texto, ignorado por leitores de tela. */
function Icone({ children }: { children: React.ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export const IconeInicio = () => (
  <Icone>
    <path d="M3 11l9-7 9 7" />
    <path d="M5 9.5V20h5v-6h4v6h5V9.5" />
  </Icone>
);

export const IconeDashboard = () => (
  <Icone>
    <rect x="3" y="3" width="7" height="9" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="12" width="7" height="9" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
  </Icone>
);

export const IconeRecepcao = () => (
  <Icone>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4V3h6v1" />
    <path d="M9 10h6M9 14h6M9 18h3" />
  </Icone>
);

export const IconeNovaTriagem = () => (
  <Icone>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 8v8M8 12h8" />
  </Icone>
);

export const IconePacientes = () => (
  <Icone>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20" />
  </Icone>
);

export const IconeContatos = () => (
  <Icone>
    <circle cx="12" cy="5" r="2.5" />
    <circle cx="5" cy="18" r="2.5" />
    <circle cx="19" cy="18" r="2.5" />
    <path d="M12 7.5v4M12 11.5l-5.5 4.5M12 11.5l5.5 4.5" />
  </Icone>
);

export const IconeFarmacia = () => (
  <Icone>
    <rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)" />
    <path d="M8.5 8.5l7 7" />
  </Icone>
);

export const IconeSair = () => (
  <Icone>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5M21 12H9" />
  </Icone>
);

const IconeClinica = () => (
  <Icone>
    <path d="M5 3v5a4 4 0 0 0 8 0V3" />
    <path d="M9 12v3a5 5 0 0 0 10 0v-2" />
    <circle cx="19" cy="11" r="2" />
  </Icone>
);

const IconeNeurologica = () => (
  <Icone>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11" />
    <path d="M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5" />
    <path d="M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.9-2.6L3.5 15a1.6 1.6 0 0 1 2.6-1.9L8 15" />
  </Icone>
);

const IconeDiagnostico = () => (
  <Icone>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
    <path d="M14 3v6h6" />
    <path d="M9 15l2 2 4-4" />
  </Icone>
);

const IconeMultidisciplinar = () => (
  <Icone>
    <circle cx="12" cy="5" r="2.5" />
    <circle cx="5" cy="18" r="2.5" />
    <circle cx="19" cy="18" r="2.5" />
    <path d="M10.8 7.2l-4.6 8.6M13.2 7.2l4.6 8.6M7.5 18h9" />
  </Icone>
);

const IconeVigilancia = () => (
  <Icone>
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icone>
);

export const IconeMenu = () => (
  <Icone>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Icone>
);

export const IconeVoltar = () => (
  <Icone>
    <path d="M19 12H5M11 18l-6-6 6-6" />
  </Icone>
);

/** Balão de conversa do botão de feedback da versão de testes. */
export const IconeFeedback = () => (
  <Icone>
    <path d="M21 12a8 8 0 0 1-11.8 7L3 21l2-5.6A8 8 0 1 1 21 12z" />
    <path d="M8.5 10.5h7M8.5 14h4.5" />
  </Icone>
);

export const ICONE_DA_AVALIACAO: Record<CaminhoAvaliacao, () => React.ReactNode> = {
  "avaliacao-clinica": IconeClinica,
  neurologica: IconeNeurologica,
  diagnostico: IconeDiagnostico,
  multidisciplinar: IconeMultidisciplinar,
  vigilancia: IconeVigilancia,
};
