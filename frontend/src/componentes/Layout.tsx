/**
 * Moldura das telas autenticadas: painel lateral de navegação e área de conteúdo.
 *
 * Em telas largas o painel fica fixo à esquerda. Abaixo de `lg` ele se recolhe e
 * abre por um botão ☰, sobre um fundo escuro que o fecha ao ser clicado.
 */

import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { sessao as apiSessao } from "../api/recursos";
import { AVALIACOES, type CaminhoAvaliacao } from "../avaliacoes";
import type { ISessao } from "../types";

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

const IconeDashboard = () => (
  <Icone>
    <rect x="3" y="3" width="7" height="9" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="12" width="7" height="9" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
  </Icone>
);

const IconeRecepcao = () => (
  <Icone>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4V3h6v1" />
    <path d="M9 10h6M9 14h6M9 18h3" />
  </Icone>
);

const IconePacientes = () => (
  <Icone>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5A6.5 6.5 0 0 1 21.5 20" />
  </Icone>
);

const IconeFarmacia = () => (
  <Icone>
    <rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-45 12 12)" />
    <path d="M8.5 8.5l7 7" />
  </Icone>
);

const IconeSair = () => (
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

const IconeMenu = () => (
  <Icone>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Icone>
);

const LINKS = [
  { para: "/", rotulo: "Dashboard", fim: true, icone: IconeDashboard },
  { para: "/recepcao", rotulo: "Recepção", fim: false, icone: IconeRecepcao },
  { para: "/pacientes", rotulo: "Pacientes", fim: false, icone: IconePacientes },
  { para: "/farmacia", rotulo: "Farmácia", fim: false, icone: IconeFarmacia },
];

const ICONE_DA_AVALIACAO: Record<CaminhoAvaliacao, () => React.ReactNode> = {
  "avaliacao-clinica": IconeClinica,
  neurologica: IconeNeurologica,
  diagnostico: IconeDiagnostico,
  multidisciplinar: IconeMultidisciplinar,
  vigilancia: IconeVigilancia,
};

const LINKS_AVALIACOES = AVALIACOES.map((a) => ({
  para: `/${a.caminho}`,
  rotulo: a.rotulo,
  fim: false,
  icone: ICONE_DA_AVALIACAO[a.caminho],
}));

function classeDoLink({ isActive }: { isActive: boolean }): string {
  return `flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${
    isActive ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100"
  }`;
}

function Marca() {
  return (
    <div className="leading-tight">
      <div className="text-lg font-bold tracking-tight text-teal-700">
        Vigia<span className="text-slate-900">Hanseníase</span>
      </div>
      <div className="text-xs text-slate-500">Ambulatório de especialidade</div>
    </div>
  );
}

export function Layout({
  sessao,
  aoSair,
}: {
  sessao: Extract<ISessao, { autenticado: true }>;
  aoSair: () => void;
}) {
  // Só tem efeito abaixo de `lg`; acima disso o painel fica sempre visível.
  const [menuAberto, setMenuAberto] = useState(false);

  useEffect(() => {
    if (!menuAberto) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") setMenuAberto(false);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [menuAberto]);

  async function sair() {
    // Mesmo que o DELETE falhe, a tela volta ao login: um botão que não reage
    // é pior. Se o cookie ainda valer, o próximo GET /api/sessao/ reabre a sessão.
    try {
      await apiSessao.sair();
    } finally {
      aoSair();
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <aside
        aria-label="Navegação principal"
        className={`fixed inset-y-0 left-0 z-40 flex w-60 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
          menuAberto ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-slate-200 px-5 py-4">
          <Marca />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {LINKS.map((link) => (
            <NavLink
              key={link.para}
              to={link.para}
              end={link.fim}
              onClick={() => setMenuAberto(false)}
              className={classeDoLink}
            >
              <link.icone />
              {link.rotulo}
            </NavLink>
          ))}

          <p className="px-3 pb-1 pt-5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            Avaliações
          </p>
          {LINKS_AVALIACOES.map((link) => (
            <NavLink
              key={link.para}
              to={link.para}
              end={link.fim}
              onClick={() => setMenuAberto(false)}
              className={classeDoLink}
            >
              <link.icone />
              {link.rotulo}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 px-3 py-4">
          <div className="mb-3 px-3 text-sm leading-tight">
            <div className="truncate font-medium">{sessao.nome}</div>
            <div className="truncate text-xs text-slate-500">
              {sessao.perfis.length > 0
                ? sessao.perfis.join(", ")
                : sessao.e_administrador
                  ? "Administrador"
                  : "Sem perfil atribuído"}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void sair()}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
          >
            <IconeSair />
            Sair
          </button>
        </div>
      </aside>

      {menuAberto && (
        <div
          aria-hidden="true"
          onClick={() => setMenuAberto(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
        />
      )}

      <div className="lg:pl-60">
        <div className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            aria-expanded={menuAberto}
            className="rounded-md p-1.5 text-slate-700 transition hover:bg-slate-100"
          >
            <IconeMenu />
          </button>
          <Marca />
        </div>

        <main className="mx-auto max-w-7xl px-6 py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
