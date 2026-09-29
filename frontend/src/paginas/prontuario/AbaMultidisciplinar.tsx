/**
 * Abas multidisciplinares — a visão 360° do minimundo.
 *
 * Serviço Social, Fisioterapia e Psicologia escrevem **dentro do mesmo prontuário**,
 * e não em fichas paralelas. É o que permite ao médico ver, na hora da consulta, que
 * a paciente está em insegurança alimentar, e à assistente social ver que ela tem
 * grau 2 nas mãos — sem que nenhum dos dois precise pedir a pasta ao outro.
 *
 * Os formulários são gerados a partir de `GET /api/multidisciplinar/estrutura/`; ver
 * `FichaDinamica`.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { ErroApi } from "../../api/cliente";
import {
  atualizarAtendimentoMultidisciplinar,
  criarAtendimentoMultidisciplinar,
  listarAtendimentosMultidisciplinares,
  obterEstruturaMultidisciplinar,
} from "../../api/recursos";
import { AreaTexto, Bloco } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { FichaDinamica } from "../../componentes/FichaDinamica";
import { formatarData } from "../../formato";
import {
  Especialidade,
  RotuloEspecialidade,
  opcoes,
  type IAtendimentoMultidisciplinar,
  type IEstruturaMultidisciplinar,
  type MapaClinico,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

/** Qual perfil da equipe responde por cada aba (decisão D4). */
const PERFIL_DA_ABA: Record<Especialidade, string> = {
  SERVICO_SOCIAL: "Serviço Social",
  FISIOTERAPIA: "Fisioterapia",
  PSICOLOGIA: "Psicologia",
};

function Formulario({
  estrutura,
  especialidade,
  atendimento,
  pessoa,
  aoGravar,
  aoCancelar,
}: {
  estrutura: IEstruturaMultidisciplinar;
  especialidade: Especialidade;
  atendimento: IAtendimentoMultidisciplinar | null;
  pessoa: string;
  aoGravar: (id: string) => void;
  /** Desiste do atendimento novo sem gravar. */
  aoCancelar: () => void;
}) {
  const cliente = useQueryClient();
  const [dados, setDados] = useState<MapaClinico>(
    atendimento?.dados_atendimento ?? estrutura.em_branco[especialidade],
  );
  const [evolucao, setEvolucao] = useState(atendimento?.evolucao ?? "");
  const [falha, setFalha] = useState<string | null>(null);

  const salvar = useMutation({
    mutationFn: () => {
      const corpo = {
        pessoa,
        especialidade,
        data_atendimento: atendimento?.data_atendimento ?? new Date().toISOString().slice(0, 10),
        dados_atendimento: dados,
        evolucao,
        // Em branco: o backend carimba quem está na sessão.
        profissional_responsavel: atendimento?.profissional_responsavel ?? null,
      };
      return atendimento === null
        ? criarAtendimentoMultidisciplinar(corpo)
        : atualizarAtendimentoMultidisciplinar(atendimento.id_atendimento, corpo);
    },
    onSuccess: async (gravado) => {
      await cliente.invalidateQueries({ queryKey: ["multidisciplinar"] });
      // A resposta já traz a renda per capita recalculada pelo servidor.
      setDados(gravado.dados_atendimento);
      aoGravar(gravado.id_atendimento);
    },
    onError: (e) => {
      setFalha(
        e instanceof ErroApi ? e.message : "Não foi possível gravar o atendimento.",
      );
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setFalha(null);
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <Bloco
        titulo={`Ficha de ${RotuloEspecialidade[especialidade]}`}
        descricao={`Preenchimento do perfil ${PERFIL_DA_ABA[especialidade]}, no prontuário unificado do paciente.`}
      >
        <FichaDinamica
          campos={estrutura.fichas[especialidade]}
          valores={dados}
          aoMudar={(chave, valor) => setDados((atual) => ({ ...atual, [chave]: valor }))}
        />
        <AreaTexto
          id="evolucao"
          rotulo="Evolução"
          larguraClasse="sm:col-span-6"
          rows={4}
          value={evolucao}
          onChange={(e) => setEvolucao(e.target.value)}
        />
      </Bloco>

      {falha !== null && (
        <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {falha}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending
            ? "Gravando…"
            : atendimento === null
              ? "Registrar atendimento"
              : "Salvar atendimento"}
        </button>
        {atendimento === null && (
          <button
            type="button"
            onClick={aoCancelar}
            className="text-sm text-slate-600 underline"
          >
            Cancelar
          </button>
        )}
        {atendimento?.profissional_nome && (
          <span className="text-sm text-slate-500">
            Preenchido por <strong>{atendimento.profissional_nome}</strong>
          </span>
        )}
      </div>
    </form>
  );
}

export function AbaMultidisciplinar() {
  const paciente = usePacienteDoProntuario();
  const [especialidade, setEspecialidade] = useState<Especialidade>(
    Especialidade.SERVICO_SOCIAL,
  );
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);

  const estrutura = useQuery({
    queryKey: ["multidisciplinar-estrutura"],
    queryFn: obterEstruturaMultidisciplinar,
  });
  const atendimentos = useQuery({
    queryKey: ["multidisciplinar", paciente.id_pessoa],
    queryFn: () => listarAtendimentosMultidisciplinares(paciente.id_pessoa),
  });

  if (estrutura.isPending || atendimentos.isPending) {
    return <p className="text-slate-500">Carregando fichas…</p>;
  }
  if (estrutura.isError || atendimentos.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {(estrutura.error ?? atendimentos.error)?.message}
      </p>
    );
  }

  const daEspecialidade = atendimentos.data.results.filter(
    (a) => a.especialidade === especialidade,
  );
  const atual = novo
    ? null
    : (daEspecialidade.find((a) => a.id_atendimento === escolhido) ??
      daEspecialidade[0] ??
      null);

  return (
    <div className="space-y-5">
      <nav className="flex flex-wrap gap-1" aria-label="Especialidades">
        {opcoes(RotuloEspecialidade).map((o) => {
          const quantos = atendimentos.data.results.filter(
            (a) => a.especialidade === o.valor,
          ).length;
          return (
            <button
              key={o.valor}
              type="button"
              onClick={() => {
                setEspecialidade(o.valor);
                setEscolhido(null);
                setNovo(false);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                especialidade === o.valor
                  ? "border-teal-700 bg-teal-50 text-teal-800"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {o.rotulo}
              {quantos > 0 && (
                <span className="ml-1.5 text-xs text-slate-500">({quantos})</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
        <div className="flex flex-wrap gap-1">
          {daEspecialidade.map((a) => (
            <button
              key={a.id_atendimento}
              type="button"
              onClick={() => {
                setNovo(false);
                setEscolhido(a.id_atendimento);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                !novo && a.id_atendimento === atual?.id_atendimento
                  ? "border-teal-700 bg-teal-50 text-teal-800"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {formatarData(a.data_atendimento)}
              {a.profissional_nome && (
                <span className="ml-1.5 text-xs text-slate-500">
                  {a.profissional_nome}
                </span>
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setNovo(true);
            setEscolhido(null);
          }}
          className="ml-auto rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Novo atendimento
        </button>
      </div>

      {atual === null && !novo ? (
        <EstadoVazio>
          Nenhum atendimento de {RotuloEspecialidade[especialidade]} registrado para{" "}
          {paciente.nome_completo}.
          <br />
          Clique em <strong>Novo atendimento</strong> para preencher a ficha.
        </EstadoVazio>
      ) : (
        <Formulario
          key={`${especialidade}:${atual?.id_atendimento ?? "novo"}`}
          estrutura={estrutura.data}
          especialidade={especialidade}
          atendimento={atual}
          pessoa={paciente.id_pessoa}
          aoGravar={(id) => {
            setNovo(false);
            setEscolhido(id);
          }}
          aoCancelar={() => setNovo(false)}
        />
      )}
    </div>
  );
}
