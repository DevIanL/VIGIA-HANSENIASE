/**
 * Aba da Avaliação Neurológica Simplificada (ANS).
 *
 * O formulário inteiro é montado a partir de `GET /api/ans/estrutura/` — nervos,
 * músculos, pontos de monofilamento e achados de inspeção vêm do mesmo módulo que
 * calcula o GIF. Repetir essas listas aqui em TypeScript criaria duas verdades:
 * bastaria acrescentar um achado no backend para a tela deixar de perguntá-lo, em
 * silêncio.
 *
 * O GIF exibido é sempre o que o servidor gravou. A tela não recalcula nem oferece
 * campo para digitá-lo — é a regra clínica mais sensível deste módulo, e ela tem uma
 * implementação só.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  atualizarAvaliacaoNeurologica,
  criarAvaliacaoNeurologica,
  listarAvaliacoesNeurologicas,
  obterEstruturaANS,
} from "../../api/recursos";
import { Bloco, Marcacao, Selecao } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { PainelGIF } from "../../componentes/PainelGIF";
import { formatarData } from "../../formato";
import {
  AcuidadeVisual,
  CorDoMonofilamento,
  MomentoAvaliacao,
  Monofilamento,
  RotuloAcuidadeVisual,
  RotuloForcaMuscular,
  RotuloMomentoAvaliacao,
  RotuloMonofilamento,
  opcoes,
  rotuloANS,
  type IAvaliacaoNeurologica,
  type IEstruturaANS,
  type IMapaForcaMotora,
  type IMapaMonofilamentos,
  type IMapaPalpacaoNervos,
  type IMapaRostoOlhos,
  type IPontosMonofilamento,
  type ISegmentoMotor,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

interface IFicha {
  momento_avaliacao: MomentoAvaliacao;
  mapa_rosto_olhos: IMapaRostoOlhos;
  mapa_palpacao_nervos: IMapaPalpacaoNervos;
  mapa_forca_motora: IMapaForcaMotora;
  mapa_sensibilidade_monofilamentos: IMapaMonofilamentos;
}

const FORCAS = [5, 4, 3, 2, 1, 0];

/* ------------------------------------------------------------------- Olhos */

function SecaoOlhos({
  mapa,
  achados,
  aoMudar,
}: {
  mapa: IMapaRostoOlhos;
  achados: string[];
  aoMudar: (m: IMapaRostoOlhos) => void;
}) {
  return (
    <Bloco
      titulo="Olhos"
      descricao="Deformidade visível ou acuidade reduzida caracterizam grau 2; só a força palpebral reduzida, grau 1."
    >
      {(["direito", "esquerdo"] as const).map((lado) => {
        const olho = mapa[lado];
        const trocar = (campo: keyof typeof olho, valor: boolean | string | number) =>
          aoMudar({ ...mapa, [lado]: { ...olho, [campo]: valor } });
        return (
          <div key={lado} className="sm:col-span-3 space-y-3 rounded-lg bg-slate-50 p-3">
            <h3 className="text-sm font-semibold capitalize text-slate-700">Olho {lado}</h3>
            {achados.map((achado) => (
              <Marcacao
                key={achado}
                id={`olho-${lado}-${achado}`}
                rotulo={rotuloANS(achado)}
                checked={olho[achado as keyof typeof olho] === true}
                onChange={(e) => trocar(achado as keyof typeof olho, e.target.checked)}
              />
            ))}
            <Selecao
              id={`olho-${lado}-acuidade`}
              rotulo="Acuidade visual"
              value={olho.acuidade_visual}
              onChange={(e) => trocar("acuidade_visual", e.target.value as AcuidadeVisual)}
            >
              {opcoes(RotuloAcuidadeVisual).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Selecao
              id={`olho-${lado}-forca`}
              rotulo="Força palpebral (orbicular)"
              value={olho.forca_palpebral}
              onChange={(e) => trocar("forca_palpebral", Number(e.target.value))}
            >
              {FORCAS.map((f) => (
                <option key={f} value={f}>
                  {RotuloForcaMuscular[f]}
                </option>
              ))}
            </Selecao>
          </div>
        );
      })}
    </Bloco>
  );
}

/* ------------------------------------------------------------------ Nervos */

function SecaoNervos({
  mapa,
  nervos,
  aoMudar,
}: {
  mapa: IMapaPalpacaoNervos;
  nervos: string[];
  aoMudar: (m: IMapaPalpacaoNervos) => void;
}) {
  return (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-5">
      <legend className="px-2 text-sm font-semibold text-slate-800">
        Palpação de nervos
      </legend>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="py-2 font-medium">Nervo</th>
              <th scope="col" className="py-2 text-center font-medium">Espessamento D</th>
              <th scope="col" className="py-2 text-center font-medium">Dor D</th>
              <th scope="col" className="py-2 text-center font-medium">Espessamento E</th>
              <th scope="col" className="py-2 text-center font-medium">Dor E</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {nervos.map((nervo) => {
              const dados = mapa[nervo];
              if (dados === undefined) return null;
              const trocar = (
                lado: "direito" | "esquerdo",
                campo: "espessamento" | "dor",
                valor: boolean,
              ) =>
                aoMudar({
                  ...mapa,
                  [nervo]: { ...dados, [lado]: { ...dados[lado], [campo]: valor } },
                });
              return (
                <tr key={nervo}>
                  <th scope="row" className="py-2 text-left font-medium text-slate-700">
                    {rotuloANS(nervo)}
                  </th>
                  {(
                    [
                      ["direito", "espessamento"],
                      ["direito", "dor"],
                      ["esquerdo", "espessamento"],
                      ["esquerdo", "dor"],
                    ] as const
                  ).map(([lado, campo]) => (
                    <td key={`${lado}-${campo}`} className="py-2 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${rotuloANS(nervo)} ${lado}: ${campo}`}
                        checked={dados[lado][campo]}
                        onChange={(e) => trocar(lado, campo, e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        D = lado direito do paciente, E = lado esquerdo. A palpação registra o achado
        neural; ela não entra no cálculo do GIF, que se apoia em força, sensibilidade e
        inspeção.
      </p>
    </fieldset>
  );
}

/* ----------------------------------------------------------- Força motora */

function SegmentoMotor({
  titulo,
  segmento,
  musculos,
  achados,
  prefixo,
  aoMudar,
}: {
  titulo: string;
  segmento: ISegmentoMotor;
  musculos: string[];
  achados: string[];
  prefixo: string;
  aoMudar: (s: ISegmentoMotor) => void;
}) {
  return (
    <div className="sm:col-span-3 space-y-3 rounded-lg bg-slate-50 p-3">
      <h3 className="text-sm font-semibold text-slate-700">{titulo}</h3>
      {musculos.map((musculo) => (
        <Selecao
          key={musculo}
          id={`${prefixo}-forca-${musculo}`}
          rotulo={rotuloANS(musculo)}
          value={segmento.forca[musculo] ?? 5}
          onChange={(e) =>
            aoMudar({
              ...segmento,
              forca: { ...segmento.forca, [musculo]: Number(e.target.value) },
            })
          }
        >
          {FORCAS.map((f) => (
            <option key={f} value={f}>
              {RotuloForcaMuscular[f]}
            </option>
          ))}
        </Selecao>
      ))}
      <div className="space-y-1.5 border-t border-slate-200 pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Inspeção — qualquer achado caracteriza grau 2
        </p>
        {achados.map((achado) => (
          <Marcacao
            key={achado}
            id={`${prefixo}-achado-${achado}`}
            rotulo={rotuloANS(achado)}
            checked={segmento.achados[achado] === true}
            onChange={(e) =>
              aoMudar({
                ...segmento,
                achados: { ...segmento.achados, [achado]: e.target.checked },
              })
            }
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------- Monofilamentos */

function MalhaDePontos({
  titulo,
  pontos,
  valores,
  prefixo,
  aoMudar,
}: {
  titulo: string;
  pontos: string[];
  valores: IPontosMonofilamento;
  prefixo: string;
  aoMudar: (v: IPontosMonofilamento) => void;
}) {
  return (
    <div className="sm:col-span-3 space-y-2 rounded-lg bg-slate-50 p-3">
      <h3 className="text-sm font-semibold text-slate-700">{titulo}</h3>
      <div className="flex flex-wrap gap-2">
        {pontos.map((ponto) => {
          const valor = valores[ponto] ?? Monofilamento.VERDE;
          return (
            <div key={ponto} className="w-20">
              <label
                htmlFor={`${prefixo}-${ponto}`}
                className="block text-center text-xs font-medium text-slate-600"
              >
                {ponto}
              </label>
              <select
                id={`${prefixo}-${ponto}`}
                value={valor}
                onChange={(e) =>
                  aoMudar({ ...valores, [ponto]: e.target.value as Monofilamento })
                }
                title={RotuloMonofilamento[valor]}
                style={{ backgroundColor: CorDoMonofilamento[valor] }}
                className="mt-0.5 w-full cursor-pointer rounded border border-slate-300 px-1 py-1 text-center text-xs font-semibold text-white outline-none focus:ring-2 focus:ring-slate-800"
              >
                {Object.keys(CorDoMonofilamento).map((cor) => (
                  <option key={cor} value={cor} className="bg-white text-slate-900">
                    {cor}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- Formulário */

function FormularioANS({
  estrutura,
  avaliacao,
  pessoa,
  aoGravar,
  aoCancelar,
}: {
  estrutura: IEstruturaANS;
  avaliacao: IAvaliacaoNeurologica | null;
  pessoa: string;
  aoGravar: (id: string) => void;
  /** Desiste da ficha nova sem gravar. */
  aoCancelar: () => void;
}) {
  const cliente = useQueryClient();
  const branco = estrutura.ficha_em_branco;

  const [ficha, setFicha] = useState<IFicha>({
    momento_avaliacao: avaliacao?.momento_avaliacao ?? MomentoAvaliacao.INICIAL,
    mapa_rosto_olhos: avaliacao?.mapa_rosto_olhos ?? branco.mapa_rosto_olhos,
    mapa_palpacao_nervos: avaliacao?.mapa_palpacao_nervos ?? branco.mapa_palpacao_nervos,
    mapa_forca_motora: avaliacao?.mapa_forca_motora ?? branco.mapa_forca_motora,
    mapa_sensibilidade_monofilamentos:
      avaliacao?.mapa_sensibilidade_monofilamentos ??
      branco.mapa_sensibilidade_monofilamentos,
  });

  const salvar = useMutation({
    mutationFn: () => {
      const corpo = {
        pessoa,
        data_hora_avaliacao_neurologica:
          avaliacao?.data_hora_avaliacao_neurologica ?? new Date().toISOString(),
        ...ficha,
      };
      return avaliacao === null
        ? criarAvaliacaoNeurologica(corpo)
        : atualizarAvaliacaoNeurologica(avaliacao.id_avaliacao_neurologica, corpo);
    },
    onSuccess: async (gravada) => {
      await cliente.invalidateQueries({ queryKey: ["ans"] });
      aoGravar(gravada.id_avaliacao_neurologica);
    },
  });

  const motor = ficha.mapa_forca_motora;
  const sens = ficha.mapa_sensibilidade_monofilamentos;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <PainelGIF
        olhos={avaliacao?.grau_incapacidade_olhos ?? null}
        maos={avaliacao?.grau_incapacidade_maos ?? null}
        pes={avaliacao?.grau_incapacidade_pes ?? null}
        maior={avaliacao?.grau_incapacidade_maior ?? null}
      />

      <Bloco titulo="Momento da avaliação">
        <Selecao
          id="momento_avaliacao"
          rotulo="Marco do acompanhamento"
          larguraClasse="sm:col-span-3"
          value={ficha.momento_avaliacao}
          onChange={(e) =>
            setFicha({ ...ficha, momento_avaliacao: e.target.value as MomentoAvaliacao })
          }
        >
          {opcoes(RotuloMomentoAvaliacao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
      </Bloco>

      <SecaoOlhos
        mapa={ficha.mapa_rosto_olhos}
        achados={estrutura.achados_olho}
        aoMudar={(m) => setFicha({ ...ficha, mapa_rosto_olhos: m })}
      />

      <SecaoNervos
        mapa={ficha.mapa_palpacao_nervos}
        nervos={estrutura.nervos}
        aoMudar={(m) => setFicha({ ...ficha, mapa_palpacao_nervos: m })}
      />

      <Bloco titulo="Força motora e inspeção — mãos">
        <SegmentoMotor
          titulo="Mão direita"
          prefixo="mao-d"
          segmento={motor.maos.direita}
          musculos={estrutura.musculos_mao}
          achados={estrutura.achados_mao}
          aoMudar={(s) =>
            setFicha({
              ...ficha,
              mapa_forca_motora: { ...motor, maos: { ...motor.maos, direita: s } },
            })
          }
        />
        <SegmentoMotor
          titulo="Mão esquerda"
          prefixo="mao-e"
          segmento={motor.maos.esquerda}
          musculos={estrutura.musculos_mao}
          achados={estrutura.achados_mao}
          aoMudar={(s) =>
            setFicha({
              ...ficha,
              mapa_forca_motora: { ...motor, maos: { ...motor.maos, esquerda: s } },
            })
          }
        />
      </Bloco>

      <Bloco titulo="Força motora e inspeção — pés">
        <SegmentoMotor
          titulo="Pé direito"
          prefixo="pe-d"
          segmento={motor.pes.direito}
          musculos={estrutura.musculos_pe}
          achados={estrutura.achados_pe}
          aoMudar={(s) =>
            setFicha({
              ...ficha,
              mapa_forca_motora: { ...motor, pes: { ...motor.pes, direito: s } },
            })
          }
        />
        <SegmentoMotor
          titulo="Pé esquerdo"
          prefixo="pe-e"
          segmento={motor.pes.esquerdo}
          musculos={estrutura.musculos_pe}
          achados={estrutura.achados_pe}
          aoMudar={(s) =>
            setFicha({
              ...ficha,
              mapa_forca_motora: { ...motor, pes: { ...motor.pes, esquerdo: s } },
            })
          }
        />
      </Bloco>

      <Bloco
        titulo="Sensibilidade por monofilamentos"
        descricao={`Registre o filamento mais leve que o paciente sentiu em cada ponto. Na mão, o normal vai até ${estrutura.limiar_normal_mao.toLowerCase()}; no pé, até ${estrutura.limiar_normal_pe.toLowerCase()}.`}
      >
        <MalhaDePontos
          titulo="Mão direita"
          prefixo="sens-mao-d"
          pontos={estrutura.pontos_mao}
          valores={sens.maos.direita}
          aoMudar={(v) =>
            setFicha({
              ...ficha,
              mapa_sensibilidade_monofilamentos: {
                ...sens,
                maos: { ...sens.maos, direita: v },
              },
            })
          }
        />
        <MalhaDePontos
          titulo="Mão esquerda"
          prefixo="sens-mao-e"
          pontos={estrutura.pontos_mao}
          valores={sens.maos.esquerda}
          aoMudar={(v) =>
            setFicha({
              ...ficha,
              mapa_sensibilidade_monofilamentos: {
                ...sens,
                maos: { ...sens.maos, esquerda: v },
              },
            })
          }
        />
        <MalhaDePontos
          titulo="Pé direito"
          prefixo="sens-pe-d"
          pontos={estrutura.pontos_pe}
          valores={sens.pes.direito}
          aoMudar={(v) =>
            setFicha({
              ...ficha,
              mapa_sensibilidade_monofilamentos: {
                ...sens,
                pes: { ...sens.pes, direito: v },
              },
            })
          }
        />
        <MalhaDePontos
          titulo="Pé esquerdo"
          prefixo="sens-pe-e"
          pontos={estrutura.pontos_pe}
          valores={sens.pes.esquerdo}
          aoMudar={(v) =>
            setFicha({
              ...ficha,
              mapa_sensibilidade_monofilamentos: {
                ...sens,
                pes: { ...sens.pes, esquerdo: v },
              },
            })
          }
        />
      </Bloco>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending ? "Gravando…" : "Salvar e calcular GIF"}
        </button>
        {avaliacao === null && (
          <button
            type="button"
            onClick={aoCancelar}
            className="text-sm text-slate-600 underline"
          >
            Cancelar
          </button>
        )}
        <span className="text-sm text-slate-500">
          O grau é recalculado no servidor a cada gravação.
        </span>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------- Aba */

export function AbaNeurologica() {
  const paciente = usePacienteDoProntuario();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [criandoNova, setCriandoNova] = useState(false);

  const estrutura = useQuery({ queryKey: ["ans-estrutura"], queryFn: obterEstruturaANS });
  const avaliacoes = useQuery({
    queryKey: ["ans", paciente.id_pessoa],
    queryFn: () => listarAvaliacoesNeurologicas(paciente.id_pessoa),
  });

  if (estrutura.isPending || avaliacoes.isPending) {
    return <p className="text-slate-500">Carregando a ficha neurológica…</p>;
  }
  if (estrutura.isError || avaliacoes.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {(estrutura.error ?? avaliacoes.error)?.message}
      </p>
    );
  }

  const lista = avaliacoes.data.results;
  const atual = criandoNova
    ? null
    : (lista.find((a) => a.id_avaliacao_neurologica === escolhida) ?? lista[0] ?? null);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          {lista.map((a) => (
            <button
              key={a.id_avaliacao_neurologica}
              type="button"
              onClick={() => {
                setCriandoNova(false);
                setEscolhida(a.id_avaliacao_neurologica);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                !criandoNova && a.id_avaliacao_neurologica === atual?.id_avaliacao_neurologica
                  ? "border-teal-700 bg-teal-50 text-teal-800"
                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {formatarData(a.data_hora_avaliacao_neurologica.slice(0, 10))}
              <span className="ml-1.5 text-xs text-slate-500">
                GIF {a.grau_incapacidade_maior ?? "—"}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setCriandoNova(true);
            setEscolhida(null);
          }}
          className="ml-auto rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
        >
          Nova avaliação
        </button>
      </div>

      {atual === null && !criandoNova ? (
        <EstadoVazio>
          Nenhuma avaliação neurológica registrada para {paciente.nome_completo}.
          <br />
          Clique em <strong>Nova avaliação</strong> para preencher a ANS.
        </EstadoVazio>
      ) : (
        <FormularioANS
          key={atual?.id_avaliacao_neurologica ?? "nova"}
          estrutura={estrutura.data}
          avaliacao={atual}
          pessoa={paciente.id_pessoa}
          aoGravar={(id) => {
            setCriandoNova(false);
            setEscolhida(id);
          }}
          aoCancelar={() => setCriandoNova(false)}
        />
      )}
    </div>
  );
}
