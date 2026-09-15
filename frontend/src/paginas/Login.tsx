/**
 * Entrada no sistema.
 *
 * A API inteira roda sob `IsAuthenticated` (decisão D4), então sem esta tela
 * nenhuma outra é alcançável. Ela também é o ponto onde o cookie `csrftoken`
 * chega ao browser, pela chamada de `GET /api/sessao/` feita no boot.
 */

import { useState } from "react";

import { ErroApi } from "../api/cliente";
import { sessao as apiSessao } from "../api/recursos";
import type { ISessao } from "../types";

export function Login({ aoEntrar }: { aoEntrar: (s: ISessao) => void }) {
  const [usuario, setUsuario] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      aoEntrar(await apiSessao.entrar(usuario, senha));
    } catch (falha) {
      setErro(
        falha instanceof ErroApi ? falha.message : "Não foi possível conectar ao servidor.",
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold tracking-tight text-teal-700">
            Vigia<span className="text-slate-900">Hanseníase</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Gestão e controle epidemiológico do ambulatório
          </p>
        </div>

        <form
          onSubmit={(e) => void enviar(e)}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label htmlFor="usuario" className="block text-sm font-medium text-slate-700">
              Usuário
            </label>
            <input
              id="usuario"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
              required
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
            />
          </div>

          <div>
            <label htmlFor="senha" className="block text-sm font-medium text-slate-700">
              Senha
            </label>
            <input
              id="senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="current-password"
              required
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
            />
          </div>

          {erro !== null && (
            <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
              {erro}
            </p>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="w-full rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
          >
            {enviando ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
