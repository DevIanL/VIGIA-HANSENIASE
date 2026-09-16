/**
 * Moldura das telas autenticadas: barra superior, navegação e área de conteúdo.
 */

import { NavLink, Outlet } from "react-router-dom";

import { sessao as apiSessao } from "../api/recursos";
import type { ISessao } from "../types";

const LINKS = [
  { para: "/", rotulo: "Dashboard", fim: true },
  { para: "/recepcao", rotulo: "Recepção", fim: false },
  { para: "/pacientes", rotulo: "Pacientes", fim: false },
  { para: "/farmacia", rotulo: "Farmácia", fim: false },
];

export function Layout({
  sessao,
  aoSair,
}: {
  sessao: Extract<ISessao, { autenticado: true }>;
  aoSair: () => void;
}) {
  async function sair() {
    await apiSessao.sair();
    aoSair();
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-6 py-3">
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold tracking-tight text-teal-700">
              Vigia<span className="text-slate-900">Hanseníase</span>
            </span>
            <span className="text-xs text-slate-500">Ambulatório de especialidade</span>
          </div>

          <nav className="flex gap-1">
            {LINKS.map((link) => (
              <NavLink
                key={link.para}
                to={link.para}
                end={link.fim}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    isActive
                      ? "bg-teal-50 text-teal-800"
                      : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {link.rotulo}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <div className="font-medium">{sessao.nome}</div>
              <div className="text-xs text-slate-500">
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
              className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
