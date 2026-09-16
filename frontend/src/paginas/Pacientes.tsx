/**
 * Índice de pessoas — a porta para o prontuário.
 *
 * Lista pacientes e contatos juntos, porque no Master Patient Index eles são a mesma
 * entidade. O filtro por situação é o que separa quem está em tratamento de quem
 * está em monitoramento ou foi descartado.
 */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router-dom";

import { listarPessoas } from "../api/recursos";
import { contar, formatarData } from "../formato";
import { RotuloStatusGeral, StatusGeral, opcoes, type IPessoa } from "../types";

const CORES_STATUS: Record<StatusGeral, string> = {
  EM_TRATAMENTO: "bg-teal-100 text-teal-800",
  SUSPEITO: "bg-amber-100 text-amber-900",
  MONITORAMENTO: "bg-sky-100 text-sky-900",
  POS_ALTA: "bg-violet-100 text-violet-900",
  DESCARTADO: "bg-slate-200 text-slate-700",
  ABANDONO: "bg-red-100 text-red-900",
  OBITO: "bg-slate-800 text-white",
  TRANSFERIDO: "bg-slate-200 text-slate-700",
};

function Linha({ pessoa }: { pessoa: IPessoa }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3">
        <Link
          to={`/pacientes/${pessoa.id_pessoa}`}
          className="font-medium text-teal-800 underline"
        >
          {pessoa.nome_completo}
        </Link>
        <div className="text-xs text-slate-500">
          {formatarData(pessoa.data_nascimento)} · {pessoa.idade} anos ·{" "}
          {pessoa.cartao_sus ?? "sem cartão SUS"}
        </div>
      </td>
      <td className="px-4 py-3">
        <span
          className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${CORES_STATUS[pessoa.status_geral]}`}
        >
          {RotuloStatusGeral[pessoa.status_geral]}
        </span>
      </td>
      <td className="px-4 py-3 text-slate-600">
        {pessoa.unidade_nome}
        <div className="text-xs text-slate-500">
          {pessoa.acs_referencia || "sem ACS vinculado"}
        </div>
      </td>
      <td className="px-4 py-3 text-slate-600">{pessoa.telefone || "—"}</td>
    </tr>
  );
}

export function Pacientes() {
  const [termo, setTermo] = useState("");
  const [status, setStatus] = useState<StatusGeral | "">("");

  const pessoas = useQuery({
    queryKey: ["pessoas", termo.trim(), status],
    queryFn: () =>
      listarPessoas({
        search: termo.trim() || undefined,
        status_geral: status || undefined,
        ordering: "nome_completo",
      }),
  });

  const lista = pessoas.data?.results ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pessoas</h1>
        <p className="text-sm text-slate-500">
          Pacientes e contatos no mesmo índice — é o que permite a um contato virar
          paciente sem perder o histórico.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Buscar por nome, cartão SUS ou nome da mãe"
          aria-label="Buscar pessoa"
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as StatusGeral | "")}
          aria-label="Filtrar por situação"
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        >
          <option value="">Todas as situações</option>
          {opcoes(RotuloStatusGeral).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex items-baseline justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="font-semibold">Resultados</h2>
          <span className="text-xs text-slate-500">
            {contar(pessoas.data?.count ?? 0, "pessoa")}
          </span>
        </header>

        {pessoas.isPending ? (
          <p className="px-4 py-10 text-center text-slate-500">Carregando…</p>
        ) : pessoas.isError ? (
          <p role="alert" className="px-4 py-10 text-center text-red-800">
            {pessoas.error.message}
          </p>
        ) : lista.length === 0 ? (
          <p className="px-4 py-10 text-center text-slate-500">
            Nenhuma pessoa encontrada com esses critérios.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Pessoa</th>
                  <th scope="col" className="px-4 py-2 font-medium">Situação</th>
                  <th scope="col" className="px-4 py-2 font-medium">Territorialização</th>
                  <th scope="col" className="px-4 py-2 font-medium">Telefone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map((p) => (
                  <Linha key={p.id_pessoa} pessoa={p} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
