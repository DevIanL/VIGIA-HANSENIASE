/**
 * Busca de pessoa já cadastrada.
 *
 * É a defesa do Master Patient Index na porta de entrada: antes de abrir ficha
 * nova, a recepção procura. Um contato que já foi mapeado na árvore familiar, ou
 * um paciente que voltou meses depois, precisa reaproveitar o mesmo cadastro — é o
 * que preserva o histórico de vigilância e evita prontuário duplicado.
 */

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { listarPessoas } from "../api/recursos";
import { formatarCartaoSus, formatarCpf, formatarData, termoDeBusca } from "../formato";
import { RotuloStatusGeral, type IPessoa } from "../types";

export function BuscaPessoa({ aoSelecionar }: { aoSelecionar: (p: IPessoa) => void }) {
  const [termo, setTermo] = useState("");
  const consultar = termo.trim().length >= 3;

  const resultados = useQuery({
    queryKey: ["busca-pessoas", termoDeBusca(termo)],
    queryFn: () => listarPessoas({ search: termoDeBusca(termo) }),
    enabled: consultar,
  });

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="busca-pessoa" className="block text-sm font-medium text-slate-700">
          Procurar cadastro existente
        </label>
        <input
          id="busca-pessoa"
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Nome, cartão SUS ou nome da mãe"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
        />
        <p className="mt-1 text-xs text-slate-500">
          Digite ao menos 3 caracteres. Reaproveitar o cadastro preserva o histórico da
          pessoa.
        </p>
      </div>

      {consultar && resultados.isPending && (
        <p className="text-sm text-slate-500">Procurando…</p>
      )}

      {consultar && resultados.isSuccess && resultados.data.results.length === 0 && (
        <p className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Ninguém encontrado com “{termo.trim()}”. Cadastre abaixo.
        </p>
      )}

      {resultados.isSuccess && resultados.data.results.length > 0 && (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-md border border-slate-200">
          {resultados.data.results.map((pessoa) => (
            <li key={pessoa.id_pessoa}>
              <button
                type="button"
                onClick={() => aoSelecionar(pessoa)}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition hover:bg-teal-50"
              >
                <span>
                  <span className="font-medium">{pessoa.nome_completo}</span>
                  <span className="block text-xs text-slate-500">
                    {formatarData(pessoa.data_nascimento)} · {pessoa.idade} anos ·{" "}
                    {pessoa.cartao_sus ? formatarCartaoSus(pessoa.cartao_sus) : "sem cartão SUS"}
                    {pessoa.cpf ? ` · CPF ${formatarCpf(pessoa.cpf)}` : ""}
                    {pessoa.nome_mae ? ` · mãe: ${pessoa.nome_mae}` : ""}
                  </span>
                </span>
                <span className="whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                  {RotuloStatusGeral[pessoa.status_geral]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
