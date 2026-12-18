/**
 * Moldura das telas autenticadas: painel lateral de navegação e área de conteúdo.
 *
 * Em telas largas o painel fica fixo à esquerda. Abaixo de `lg` ele se recolhe e
 * abre por um botão ☰, sobre um fundo escuro que o fecha ao ser clicado.
 */

import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { sessao as apiSessao } from "../api/recursos";
import { AVALIACOES } from "../avaliacoes";
import { rotuloDosPerfis } from "../sessao";
import type { ISessao } from "../types";
import { BotaoFeedback } from "./BotaoFeedback";
import { BotaoVoltar } from "./BotaoVoltar";
import {
  ICONE_DA_AVALIACAO,
  IconeContatos,
  IconeDashboard,
  IconeFarmacia,
  IconeInicio,
  IconeMenu,
  IconePacientes,
  IconeRecepcao,
  IconeSair,
} from "./icones";

const LINKS = [
  { para: "/", rotulo: "Início", fim: true, icone: IconeInicio },
  {
    para: "/dashboard",
    rotulo: "Dashboard",
    fim: false,
    icone: IconeDashboard,
  },
  { para: "/recepcao", rotulo: "Cadastro", fim: false, icone: IconeRecepcao },
  {
    para: "/pacientes",
    rotulo: "Pacientes",
    fim: false,
    icone: IconePacientes,
  },
  { para: "/contatos", rotulo: "Contatos", fim: false, icone: IconeContatos },
  { para: "/farmacia", rotulo: "Farmácia", fim: false, icone: IconeFarmacia },
];

const LINKS_AVALIACOES = AVALIACOES.map((a) => ({
  para: `/${a.caminho}`,
  rotulo: a.rotulo,
  fim: false,
  icone: ICONE_DA_AVALIACAO[a.caminho],
  corAtiva: a.cores.menuAtivo,
}));

/** Cada avaliação acende o item do menu com a cor do seu módulo. */
function classeDoLink(corAtiva = "bg-teal-50 text-teal-800") {
  return ({ isActive }: { isActive: boolean }): string =>
    `flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${
      isActive ? corAtiva : "text-slate-600 hover:bg-slate-100"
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
              className={classeDoLink()}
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
              className={classeDoLink(link.corAtiva)}
            >
              <link.icone />
              {link.rotulo}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 px-3 py-4">
          <div className="mb-3 px-3 text-sm leading-tight">
            <div className="truncate font-medium">{sessao.nome}</div>
            <div className="truncate text-xs text-slate-500">{rotuloDosPerfis(sessao)}</div>
            {sessao.banco !== null && (
              // Só exibição: o banco vem da sessão, e quem o escolhe é o backend.
              <div className="mt-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-800">
                Ambiente de testes · banco {sessao.banco}
              </div>
            )}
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
          <BotaoVoltar />
          <Outlet />
        </main>
      </div>

      {/* Só aparece no build da versão de testes (VITE_ENABLE_FEEDBACK). */}
      <BotaoFeedback />
    </div>
  );
}
