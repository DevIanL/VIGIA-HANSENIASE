/**
 * Busca e tabela de pessoas do Master Patient Index.
 *
 * Usada pela aba Pacientes (que abre o prontuário completo) e pelas abas de
 * avaliação do painel (que abrem direto a avaliação escolhida). Só o destino do
 * link muda — a busca e o filtro são os mesmos.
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
  CONTATO: "bg-cyan-100 text-cyan-900",
  MONITORAMENTO: "bg-sky-100 text-sky-900",
  POS_ALTA: "bg-violet-100 text-violet-900",
  DESCARTADO: "bg-slate-200 text-slate-700",
  ABANDONO: "bg-red-100 text-red-900",
  OBITO: "bg-slate-800 text-white",
  TRANSFERIDO: "bg-slate-200 text-slate-700",
};

function Linha({ pessoa, destino }: { pessoa: IPessoa; destino: string }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3">
        <Link to={destino} className="font-medium text-teal-800 underline">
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

/** Valor do `<select>` que representa o recorte padrão do módulo. */
const PADRAO = "__padrao__";

export function TabelaPessoas({
  destino,
  statusPadrao = [],
}: {
  destino: (p: IPessoa) => string;
  /** Situações que a lista mostra ao abrir; vazio = todas. */
  statusPadrao?: readonly StatusGeral[];
}) {
  const temPadrao = statusPadrao.length > 0;
  const [termo, setTermo] = useState("");
  const [status, setStatus] = useState<StatusGeral | "" | typeof PADRAO>(
    temPadrao ? PADRAO : "",
  );

  const recortePadrao = statusPadrao.map((s) => RotuloStatusGeral[s]).join(", ");
  const recorteAtivo =
    status === PADRAO ? recortePadrao : status ? RotuloStatusGeral[status] : "todas as situações";

  const pessoas = useQuery({
    queryKey: ["pessoas", termo.trim(), status, statusPadrao],
    queryFn: () =>
      listarPessoas({
        search: termo.trim() || undefined,
        status_geral: status && status !== PADRAO ? status : undefined,
        status_geral__in: status === PADRAO ? statusPadrao.join(",") : undefined,
        ordering: "nome_completo",
      }),
  });

  const lista = pessoas.data?.results ?? [];

  return (
    <div className="space-y-6">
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
          onChange={(e) => setStatus(e.target.value as StatusGeral | "" | typeof PADRAO)}
          aria-label="Filtrar por situação"
          className="max-w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        >
          {temPadrao && <option value={PADRAO}>Padrão deste módulo ({recortePadrao})</option>}
          <option value="">Todas as situações</option>
          {opcoes(RotuloStatusGeral).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </select>
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="font-semibold">Resultados</h2>
            <p className="text-xs text-slate-500">Mostrando: {recorteAtivo}</p>
          </div>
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
                  <Linha key={p.id_pessoa} pessoa={p} destino={destino(p)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
