/**
 * Prontuário unificado do paciente.
 *
 * Moldura comum das abas clínicas: cabeçalho com a identificação sempre visível e as
 * abas como rotas filhas, para que cada uma tenha URL própria e possa ser
 * compartilhada entre profissionais.
 *
 * O prontuário é um só, por paciente. Serviço Social, Fisioterapia e Psicologia
 * escrevem aqui dentro em vez de manterem fichas paralelas — é o que o minimundo
 * chama de visão 360°.
 *
 * Com `avaliacao`, a mesma moldura serve às abas de avaliação do painel lateral:
 * mostra só a avaliação escolhida, sem as abas internas, com o caminho de volta
 * para a lista de pacientes daquela avaliação.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useNavigate, useParams } from "react-router-dom";

import { obterPessoa, removerPessoa } from "../api/recursos";
import { moduloDaAvaliacao, type CaminhoAvaliacao } from "../avaliacoes";
import { ICONE_DA_AVALIACAO } from "../componentes/icones";
import { formatarCartaoSus, formatarCpf, formatarData, formatarTelefone } from "../formato";
import { RotuloSexo, RotuloStatusGeral, type ISessao } from "../types";

const ABAS = [
  { para: ".", rotulo: "Avaliação clínica", fim: true },
  { para: "neurologica", rotulo: "Neurológica (ANS)", fim: false },
  { para: "diagnostico", rotulo: "Diagnóstico (SINAN)", fim: false },
  { para: "multidisciplinar", rotulo: "Multidisciplinar", fim: false },
  { para: "vigilancia", rotulo: "Vigilância", fim: false },
];

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{rotulo}</dt>
      <dd className="text-sm font-medium text-slate-800">{valor || "—"}</dd>
    </div>
  );
}

function historico(resposta: boolean | null, descricao: string): string {
  if (resposta === null) return "Não informado";
  return resposta ? descricao || "Sim" : "Não";
}

export function Prontuario({
  avaliacao,
}: {
  /** Modo avaliação única: esconde as abas internas e volta à lista do módulo. */
  avaliacao?: CaminhoAvaliacao;
} = {}) {
  const { id = "" } = useParams();
  const cliente = useQueryClient();
  const navegar = useNavigate();
  const sessao = cliente.getQueryData<ISessao>(["sessao"]);
  const remover = useMutation({
    mutationFn: () => removerPessoa(id),
    onSuccess: () => {
      navegar("/pacientes", { replace: true });
      void cliente.invalidateQueries();
    },
  });
  const modulo = avaliacao ? moduloDaAvaliacao(avaliacao) : undefined;
  const Icone = avaliacao ? ICONE_DA_AVALIACAO[avaliacao] : undefined;
  const pessoa = useQuery({
    queryKey: ["pessoa", id],
    queryFn: () => obterPessoa(id),
    enabled: id !== "",
  });

  if (pessoa.isPending) return <p className="text-slate-500">Carregando prontuário…</p>;
  if (pessoa.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {pessoa.error.message}
      </p>
    );
  }

  const p = pessoa.data;

  return (
    <div className="space-y-6">
      {modulo && Icone && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${modulo.cores.faixa}`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-md p-1.5 ${modulo.cores.icone}`}>
              <Icone />
            </span>
            <h2 className={`text-lg font-semibold ${modulo.cores.titulo}`}>{modulo.rotulo}</h2>
            <Link
              to={`/${avaliacao}`}
              className={`text-sm font-medium underline ${modulo.cores.titulo}`}
            >
              Trocar paciente
            </Link>
          </div>
          <Link
            to={`/pacientes/${p.id_pessoa}`}
            className="text-sm text-slate-600 underline hover:text-slate-800"
          >
            Abrir prontuário completo
          </Link>
        </div>
      )}

      <header className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{p.nome_completo}</h1>
            <p className="text-sm text-slate-500">
              {formatarData(p.data_nascimento)} · {p.idade} anos · {RotuloSexo[p.sexo]}
              {p.gestante && " · gestante"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-700">
              {RotuloStatusGeral[p.status_geral]}
            </span>
            <Link
              to={`/pacientes/${id}/editar`}
              className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800"
            >
              Editar cadastro
            </Link>
            <Link
              to={`/farmacia/${id}`}
              className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800"
            >
              Farmácia
            </Link>
            <Link
              to={`/pacientes/${id}/imprimir`}
              className="rounded-md border border-teal-700 px-3 py-1.5 text-sm font-medium text-teal-800"
            >
              Imprimir prontuário
            </Link>
            {sessao?.autenticado && sessao.e_administrador && (
              <button
                type="button"
                disabled={remover.isPending}
                onClick={() => {
                  if (
                    window.confirm(
                      `Remover ${p.nome_completo} das listas do sistema? O histórico ficará arquivado.`,
                    )
                  )
                    remover.mutate();
                }}
                className="rounded-md border border-red-600 px-3 py-1.5 text-sm font-medium text-red-800"
              >
                Remover paciente
              </button>
            )}
          </div>
        </div>

        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Dado rotulo="CPF" valor={formatarCpf(p.cpf)} />
          <Dado rotulo="Cartão SUS" valor={formatarCartaoSus(p.cartao_sus)} />
          <Dado rotulo="Telefone" valor={formatarTelefone(p.telefone)} />
          <Dado rotulo="UBS de referência" valor={p.unidade_nome} />
          <Dado rotulo="ACS" valor={p.acs_referencia} />
        </dl>
        <dl className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
          <Dado
            rotulo="Alergias medicamentosas"
            valor={historico(p.alergias_medicamentosas, p.descricao_alergias_medicamentosas)}
          />
          <Dado rotulo="Comorbidades" valor={historico(p.comorbidades, p.descricao_comorbidades)} />
          <Dado
            rotulo="Medicamentos em uso"
            valor={historico(p.medicamentos_em_uso, p.descricao_medicamentos_em_uso)}
          />
        </dl>
        {remover.isError && (
          <p role="alert" className="mt-3 text-sm text-red-800">
            {remover.error.message}
          </p>
        )}
      </header>

      {!avaliacao && (
        <nav className="flex gap-1 border-b border-slate-200">
          {ABAS.map((aba) => (
            <NavLink
              key={aba.rotulo}
              to={aba.para}
              end={aba.fim}
              // Trocar de aba não empilha histórico: um "Voltar" sai do prontuário.
              replace
              className={({ isActive }) =>
                `-mb-px border-b-2 px-4 py-2 text-sm font-medium transition ${
                  isActive
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`
              }
            >
              {aba.rotulo}
            </NavLink>
          ))}
        </nav>
      )}

      <Outlet context={p} />
    </div>
  );
}
