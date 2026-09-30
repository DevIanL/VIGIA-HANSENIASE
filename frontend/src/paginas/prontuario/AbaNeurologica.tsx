/**
 * Aba da Avaliação Neurológica Simplificada (ANS).
 *
 * Espelha o formulário oficial do Ministério da Saúde (`.context/05-ANS.md`): face,
 * membros superiores, membros inferiores e resultados, sempre com o lado **direito**
 * e o **esquerdo** do paciente lado a lado, como nas colunas do papel.
 *
 * O formulário inteiro é montado a partir de `GET /api/ans/estrutura/` — itens,
 * nervos, ações de força, pontos, anotações e rótulos vêm do mesmo módulo que calcula
 * o GIF. Repetir essas listas aqui em TypeScript criaria duas verdades: bastaria
 * acrescentar um achado no backend para a tela deixar de perguntá-lo, em silêncio.
 *
 * O GIF exibido é sempre o que o servidor gravou. A tela não recalcula nem oferece
 * campo para digitá-lo — é a regra clínica mais sensível deste módulo, e ela tem uma
 * implementação só.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import {
  atualizarAvaliacaoNeurologica,
  criarAvaliacaoNeurologica,
  listarAvaliacoesNeurologicas,
  obterEstruturaANS,
} from "../../api/recursos";
import { AreaTexto, Bloco, Selecao } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { PainelGIF } from "../../componentes/PainelGIF";
import { formatarData } from "../../formato";
import {
  MarcacaoDoMonofilamento,
  MomentoAvaliacao,
  NomeDoMonofilamento,
  RotuloMomentoAvaliacao,
  opcoes,
  type IAchadosOlho,
  type IAvaliacaoNeurologica,
  type IEstruturaANS,
  type IItemANS,
  type IMapaForcaMotora,
  type IMapaMonofilamentos,
  type IMapaPalpacaoNervos,
  type IMapaRostoOlhos,
  type INervosDoMembro,
  type ISegmentoMotor,
  type ISensibilidadeLado,
  type Monofilamento,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

interface IFicha {
  momento_avaliacao: MomentoAvaliacao;
  mapa_rosto_olhos: IMapaRostoOlhos;
  mapa_palpacao_nervos: IMapaPalpacaoNervos;
  mapa_forca_motora: IMapaForcaMotora;
  mapa_sensibilidade_monofilamentos: IMapaMonofilamentos;
  observacoes: string;
}

/** Um lado do paciente: a chave no JSON e o rótulo da coluna. */
interface ILado {
  chave: string;
  rotulo: string;
}

const LADOS_FACE: ILado[] = [
  { chave: "direito", rotulo: "Direito" },
  { chave: "esquerdo", rotulo: "Esquerdo" },
];
const LADOS_MAO: ILado[] = [
  { chave: "direita", rotulo: "Direita" },
  { chave: "esquerda", rotulo: "Esquerda" },
];

const CLASSE_ENTRADA =
  "w-full rounded-md border border-slate-300 px-2 py-1 text-sm outline-none " +
  "focus:border-teal-500 focus:ring-1 focus:ring-teal-500";

/* ------------------------------------------------------------ Primitivas */

/** Os S/N do formulário: dois botões, um deles sempre ativo. */
function SimNao({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: boolean;
  aoMudar: (v: boolean) => void;
}) {
  const botao = (ativo: boolean, cor: string) =>
    `px-2.5 py-1 text-xs font-semibold transition ${
      ativo ? cor : "bg-white text-slate-500 hover:bg-slate-50"
    }`;
  return (
    <div
      role="group"
      aria-label={rotulo}
      className="inline-flex overflow-hidden rounded-md border border-slate-300"
    >
      <button
        type="button"
        aria-pressed={valor}
        onClick={() => aoMudar(true)}
        className={botao(valor, "bg-red-600 text-white")}
      >
        S
      </button>
      <button
        type="button"
        aria-pressed={!valor}
        onClick={() => aoMudar(false)}
        className={`border-l border-slate-300 ${botao(!valor, "bg-teal-700 text-white")}`}
      >
        N
      </button>
    </div>
  );
}

/** Campo numérico que aceita vazio (`null` = não medido). */
function Numero({
  id,
  rotulo,
  valor,
  passo,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  valor: number | null;
  passo: string;
  aoMudar: (v: number | null) => void;
}) {
  return (
    <input
      id={id}
      type="number"
      min={0}
      step={passo}
      inputMode="decimal"
      aria-label={rotulo}
      value={valor ?? ""}
      onChange={(e) => aoMudar(e.target.value === "" ? null : Number(e.target.value))}
      className={`${CLASSE_ENTRADA} max-w-[7rem] text-center tabular-nums`}
    />
  );
}

/** Tabela no formato do papel: item à esquerda, uma coluna por lado. */
function TabelaBilateral({
  lados,
  children,
  item = "Item",
}: {
  lados: ILado[];
  children: ReactNode;
  item?: string;
}) {
  return (
    <div className="overflow-x-auto sm:col-span-6">
      <table className="w-full min-w-[30rem] text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th scope="col" className="py-2 font-medium">
              {item}
            </th>
            {lados.map((l) => (
              <th key={l.chave} scope="col" className="w-40 py-2 text-center font-medium">
                {l.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function Linha({ rotulo, dica, children }: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <tr>
      <th scope="row" className="py-2 pr-3 text-left font-normal text-slate-700">
        {rotulo}
        {dica !== undefined && <span className="block text-xs text-slate-500">{dica}</span>}
      </th>
      {children}
    </tr>
  );
}

function Celula({ children }: { children: ReactNode }) {
  return <td className="py-2 text-center">{children}</td>;
}

function Subtitulo({ children }: { children: ReactNode }) {
  return (
    <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600 sm:col-span-6">
      {children}
    </h3>
  );
}

/* ------------------------------------------------------------------ Face */

function SecaoFace({
  estrutura,
  mapa,
  aoMudar,
}: {
  estrutura: IEstruturaANS;
  mapa: IMapaRostoOlhos;
  aoMudar: (m: IMapaRostoOlhos) => void;
}) {
  const { nariz, olhos } = mapa;
  const trocarNariz = (lado: "direito" | "esquerdo", item: string, valor: boolean) =>
    aoMudar({ ...mapa, nariz: { ...nariz, [lado]: { ...nariz[lado], [item]: valor } } });
  const trocarOlho = (
    lado: "direito" | "esquerdo",
    campo: keyof IAchadosOlho,
    valor: IAchadosOlho[keyof IAchadosOlho],
  ) => aoMudar({ ...mapa, olhos: { ...olhos, [lado]: { ...olhos[lado], [campo]: valor } } });
  const lados = ["direito", "esquerdo"] as const;

  const linhaSimNao = (item: IItemANS, dica?: string) => (
    <Linha key={item.chave} rotulo={item.rotulo} dica={dica}>
      {lados.map((lado) => (
        <Celula key={lado}>
          <SimNao
            rotulo={`${item.rotulo} — olho ${lado}`}
            valor={olhos[lado][item.chave] === true}
            aoMudar={(v) => trocarOlho(lado, item.chave, v)}
          />
        </Celula>
      ))}
    </Linha>
  );

  return (
    <Bloco titulo="Face">
      <Subtitulo>Nariz</Subtitulo>
      <AreaTexto
        id="nariz-queixas"
        rotulo="Queixas"
        larguraClasse="sm:col-span-6"
        rows={2}
        value={nariz.queixas}
        onChange={(e) => aoMudar({ ...mapa, nariz: { ...nariz, queixas: e.target.value } })}
      />
      <TabelaBilateral lados={LADOS_FACE}>
        {estrutura.itens_nariz.map((item) => (
          <Linha key={item.chave} rotulo={item.rotulo}>
            {lados.map((lado) => (
              <Celula key={lado}>
                <SimNao
                  rotulo={`${item.rotulo} — lado ${lado}`}
                  valor={nariz[lado][item.chave] === true}
                  aoMudar={(v) => trocarNariz(lado, item.chave, v)}
                />
              </Celula>
            ))}
          </Linha>
        ))}
      </TabelaBilateral>

      <Subtitulo>Olhos</Subtitulo>
      <AreaTexto
        id="olhos-queixas"
        rotulo="Queixas"
        larguraClasse="sm:col-span-6"
        rows={2}
        value={olhos.queixas}
        onChange={(e) => aoMudar({ ...mapa, olhos: { ...olhos, queixas: e.target.value } })}
      />
      <TabelaBilateral lados={LADOS_FACE}>
        {estrutura.achados_olho_grau_1.map((item) => linhaSimNao(item, "grau 1"))}
        <Linha rotulo="Fecha olhos sem força">
          {lados.map((lado) => (
            <Celula key={lado}>
              <input
                type="text"
                aria-label={`Fecha olhos sem força — olho ${lado}`}
                value={olhos[lado].fecha_sem_forca}
                onChange={(e) => trocarOlho(lado, "fecha_sem_forca", e.target.value)}
                className={CLASSE_ENTRADA}
              />
            </Celula>
          ))}
        </Linha>
        <Linha
          rotulo="Fecha olhos com força — fenda (mm)"
          dica="0 = sem fenda. Qualquer fenda caracteriza lagoftalmo (grau 2)."
        >
          {lados.map((lado) => (
            <Celula key={lado}>
              <div className="flex justify-center">
                <Numero
                  id={`olho-${lado}-fenda`}
                  rotulo={`Fenda em mm — olho ${lado}`}
                  passo="0.5"
                  valor={olhos[lado].fenda_mm}
                  aoMudar={(v) => trocarOlho(lado, "fenda_mm", v)}
                />
              </div>
            </Celula>
          ))}
        </Linha>
        {estrutura.achados_olho_grau_2.map((item) => linhaSimNao(item, "grau 2"))}
        <Linha
          rotulo="Acuidade visual"
          dica={`Decimal, optotipos "E" a 3 m. Abaixo de ${String(estrutura.acuidade_grau_2).replace(".", ",")} = grau 2.`}
        >
          {lados.map((lado) => (
            <Celula key={lado}>
              <div className="flex justify-center">
                <Numero
                  id={`olho-${lado}-acuidade`}
                  rotulo={`Acuidade visual — olho ${lado}`}
                  passo="0.05"
                  valor={olhos[lado].acuidade_visual}
                  aoMudar={(v) => trocarOlho(lado, "acuidade_visual", v)}
                />
              </div>
            </Celula>
          ))}
        </Linha>
      </TabelaBilateral>
    </Bloco>
  );
}

/* --------------------------------------------------------------- Membros */

/** Palpação: E, D e C combináveis; nenhuma marcada é Normal (N). */
function TabelaNervos({
  estrutura,
  nervos,
  mapa,
  prefixo,
  aoMudar,
}: {
  estrutura: IEstruturaANS;
  nervos: IItemANS[];
  mapa: INervosDoMembro;
  prefixo: string;
  aoMudar: (m: INervosDoMembro) => void;
}) {
  const lados = ["direito", "esquerdo"] as const;
  return (
    <TabelaBilateral lados={LADOS_FACE} item="Nervo">
      {nervos.map((nervo) => {
        const dados = mapa[nervo.chave];
        if (dados === undefined) return null;
        return (
          <Linha key={nervo.chave} rotulo={nervo.rotulo}>
            {lados.map((lado) => {
              const marcadas = estrutura.alteracoes_nervo.filter((a) => dados[lado][a.chave]);
              return (
                <Celula key={lado}>
                  <div className="flex items-center justify-center gap-1">
                    {estrutura.alteracoes_nervo.map((alt) => {
                      const ativo = dados[lado][alt.chave] === true;
                      return (
                        <button
                          key={alt.chave}
                          id={`${prefixo}-${nervo.chave}-${lado}-${alt.chave}`}
                          type="button"
                          title={alt.rotulo}
                          aria-label={`${nervo.rotulo} ${lado}: ${alt.rotulo}`}
                          aria-pressed={ativo}
                          onClick={() =>
                            aoMudar({
                              ...mapa,
                              [nervo.chave]: {
                                ...dados,
                                [lado]: { ...dados[lado], [alt.chave]: !ativo },
                              },
                            })
                          }
                          className={`h-7 w-7 rounded-md border text-xs font-bold transition ${
                            ativo
                              ? "border-amber-600 bg-amber-500 text-white"
                              : "border-slate-300 bg-white text-slate-500 hover:bg-slate-50"
                          }`}
                        >
                          {alt.sigla}
                        </button>
                      );
                    })}
                    <span className="ml-1 w-10 text-left text-xs font-semibold text-slate-600">
                      {marcadas.length === 0 ? "N" : marcadas.map((a) => a.sigla).join("/")}
                    </span>
                  </div>
                </Celula>
              );
            })}
          </Linha>
        );
      })}
    </TabelaBilateral>
  );
}

function SecaoMembro({
  titulo,
  prefixo,
  estrutura,
  nervos,
  mapaNervos,
  aoMudarNervos,
  acoes,
  achados,
  lados,
  queixas,
  aoMudarQueixas,
  segmento,
  aoMudarSegmento,
}: {
  titulo: string;
  prefixo: string;
  estrutura: IEstruturaANS;
  nervos: IItemANS[];
  mapaNervos: INervosDoMembro;
  aoMudarNervos: (m: INervosDoMembro) => void;
  acoes: (IItemANS & { nervo: string })[];
  achados: IItemANS[];
  lados: ILado[];
  queixas: string;
  aoMudarQueixas: (q: string) => void;
  segmento: (lado: string) => ISegmentoMotor;
  aoMudarSegmento: (lado: string, s: ISegmentoMotor) => void;
}) {
  return (
    <Bloco titulo={titulo}>
      <AreaTexto
        id={`${prefixo}-queixas`}
        rotulo="Queixas"
        larguraClasse="sm:col-span-6"
        rows={2}
        value={queixas}
        onChange={(e) => aoMudarQueixas(e.target.value)}
      />

      <Subtitulo>Palpação de nervos</Subtitulo>
      <TabelaNervos
        estrutura={estrutura}
        nervos={nervos}
        mapa={mapaNervos}
        prefixo={prefixo}
        aoMudar={aoMudarNervos}
      />
      <p className="-mt-2 text-xs text-slate-500 sm:col-span-6">
        {estrutura.alteracoes_nervo.map((a) => `${a.sigla} = ${a.rotulo}`).join(" · ")} ·
        sem marcação = Normal (N). A palpação não entra no cálculo do GIF.
      </p>

      <Subtitulo>Avaliação da força</Subtitulo>
      <TabelaBilateral lados={lados} item="Ação testada">
        {acoes.map((acao) => (
          <Linha key={acao.chave} rotulo={acao.rotulo} dica={`nervo ${acao.nervo}`}>
            {lados.map((lado) => {
              const s = segmento(lado.chave);
              return (
                <Celula key={lado.chave}>
                  <select
                    aria-label={`${acao.rotulo} — ${lado.rotulo}`}
                    value={s.forca[acao.chave] ?? estrutura.forca_normal}
                    onChange={(e) =>
                      aoMudarSegmento(lado.chave, {
                        ...s,
                        forca: { ...s.forca, [acao.chave]: Number(e.target.value) },
                      })
                    }
                    className={`${CLASSE_ENTRADA} bg-white`}
                  >
                    {estrutura.escala_forca.map((f) => (
                      <option key={f.valor} value={f.valor}>
                        {f.valor} — {f.rotulo}
                      </option>
                    ))}
                  </select>
                </Celula>
              );
            })}
          </Linha>
        ))}
        {achados.map((achado) => (
          <Linha key={achado.chave} rotulo={achado.rotulo} dica="deficiência visível — grau 2">
            {lados.map((lado) => {
              const s = segmento(lado.chave);
              return (
                <Celula key={lado.chave}>
                  <SimNao
                    rotulo={`${achado.rotulo} — ${lado.rotulo}`}
                    valor={s.achados[achado.chave] === true}
                    aoMudar={(v) =>
                      aoMudarSegmento(lado.chave, {
                        ...s,
                        achados: { ...s.achados, [achado.chave]: v },
                      })
                    }
                  />
                </Celula>
              );
            })}
          </Linha>
        ))}
      </TabelaBilateral>
    </Bloco>
  );
}

/* ------------------------------------------------------- Monofilamentos */

/**
 * Pontos e anotações de uma mão ou de um pé.
 *
 * Provisório: a Etapa 2 troca esta grade pelo desenho oficial, com os pontos nas
 * posições do formulário e as anotações clicadas sobre a figura.
 */
function SensibilidadeLado({
  titulo,
  prefixo,
  estrutura,
  pontos,
  valor,
  aoMudar,
}: {
  titulo: string;
  prefixo: string;
  estrutura: IEstruturaANS;
  pontos: string[];
  valor: ISensibilidadeLado;
  aoMudar: (v: ISensibilidadeLado) => void;
}) {
  const rotuloDaAnotacao = (tipo: string) =>
    estrutura.anotacoes.find((a) => a.chave === tipo) ?? {
      chave: tipo,
      rotulo: tipo,
      simbolo: "?",
      grau_2_direto: false,
    };

  return (
    <div className="space-y-3 rounded-lg bg-slate-50 p-3 sm:col-span-3">
      <h4 className="text-sm font-semibold text-slate-700">{titulo}</h4>
      <div className="flex flex-wrap gap-2">
        {pontos.map((ponto) => {
          const cor = valor.pontos[ponto] ?? null;
          const marca = cor === null ? null : MarcacaoDoMonofilamento[cor];
          return (
            <div key={ponto} className="w-20">
              <label
                htmlFor={`${prefixo}-${ponto}`}
                className="flex items-center justify-center gap-1 text-xs font-medium text-slate-600"
              >
                <IndicadorPonto marca={marca} />
                {ponto}
              </label>
              <select
                id={`${prefixo}-${ponto}`}
                value={cor ?? ""}
                onChange={(e) =>
                  aoMudar({
                    ...valor,
                    pontos: {
                      ...valor.pontos,
                      [ponto]: e.target.value === "" ? null : (e.target.value as Monofilamento),
                    },
                  })
                }
                className="mt-0.5 w-full cursor-pointer rounded border border-slate-300 bg-white px-1 py-1 text-center text-xs outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="">—</option>
                {estrutura.monofilamentos.map((m) => (
                  <option key={m.chave} value={m.chave}>
                    {NomeDoMonofilamento[m.chave]}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200 pt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Anotações</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {estrutura.anotacoes.map((a) => (
            <button
              key={a.chave}
              type="button"
              onClick={() => aoMudar({ ...valor, anotacoes: [...valor.anotacoes, { tipo: a.chave }] })}
              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700 transition hover:bg-slate-100"
            >
              + {a.simbolo} {a.rotulo}
            </button>
          ))}
        </div>
        {valor.anotacoes.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1">
            {valor.anotacoes.map((anotacao, i) => {
              const a = rotuloDaAnotacao(anotacao.tipo);
              return (
                <li key={`${anotacao.tipo}-${i}`}>
                  <button
                    type="button"
                    title="Remover anotação"
                    onClick={() =>
                      aoMudar({ ...valor, anotacoes: valor.anotacoes.filter((_, j) => j !== i) })
                    }
                    className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 transition hover:bg-amber-200"
                  >
                    {a.simbolo} {a.rotulo} ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Pequeno círculo com a marcação oficial do filamento; vazio tracejado = não testado. */
function IndicadorPonto({
  marca,
}: {
  marca: (typeof MarcacaoDoMonofilamento)[Monofilamento] | null;
}) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      {marca === null ? (
        <circle cx="6" cy="6" r="5" fill="none" stroke="#94a3b8" strokeDasharray="2 2" />
      ) : marca.forma === "preenchido" ? (
        <circle cx="6" cy="6" r="5" fill={marca.cor} />
      ) : marca.forma === "contorno" ? (
        <circle cx="6" cy="6" r="4.5" fill="none" stroke={marca.cor} strokeWidth="1.5" />
      ) : (
        <path d="M2 2l8 8M10 2l-8 8" stroke={marca.cor} strokeWidth="2" />
      )}
    </svg>
  );
}

function LegendaMonofilamentos({ estrutura }: { estrutura: IEstruturaANS }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 sm:col-span-6">
      {estrutura.monofilamentos.map((m) => (
        <li key={m.chave} className="flex items-center gap-1">
          <IndicadorPonto marca={MarcacaoDoMonofilamento[m.chave]} />
          {NomeDoMonofilamento[m.chave]} ({m.rotulo})
        </li>
      ))}
      <li className="flex items-center gap-1">
        <IndicadorPonto marca={null} />
        não testado
      </li>
    </ul>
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
    observacoes: avaliacao?.observacoes ?? "",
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

  const nervos = ficha.mapa_palpacao_nervos;
  const motor = ficha.mapa_forca_motora;
  const sens = ficha.mapa_sensibilidade_monofilamentos;
  const mudarNervos = (membro: keyof IMapaPalpacaoNervos, m: INervosDoMembro) =>
    setFicha({ ...ficha, mapa_palpacao_nervos: { ...nervos, [membro]: m } });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <PainelGIF avaliacao={avaliacao} />

      <Bloco titulo="Avaliação">
        <Selecao
          id="momento_avaliacao"
          rotulo="Momento do acompanhamento"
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
        <div className="text-sm sm:col-span-3">
          <p className="font-medium text-slate-700">Data e profissional</p>
          <p className="mt-2 text-slate-600">
            {avaliacao === null
              ? "Registrados automaticamente ao salvar."
              : `${formatarData(avaliacao.data_hora_avaliacao_neurologica.slice(0, 10))} · ${
                  avaliacao.profissional_nome ?? "profissional não registrado"
                }`}
          </p>
        </div>
      </Bloco>

      <SecaoFace
        estrutura={estrutura}
        mapa={ficha.mapa_rosto_olhos}
        aoMudar={(m) => setFicha({ ...ficha, mapa_rosto_olhos: m })}
      />

      <SecaoMembro
        titulo="Membros superiores"
        prefixo="mmss"
        estrutura={estrutura}
        nervos={estrutura.nervos_membros_superiores}
        mapaNervos={nervos.membros_superiores}
        aoMudarNervos={(m) => mudarNervos("membros_superiores", m)}
        acoes={estrutura.acoes_mao}
        achados={estrutura.achados_mao}
        lados={LADOS_MAO}
        queixas={motor.maos.queixas}
        aoMudarQueixas={(q) =>
          setFicha({ ...ficha, mapa_forca_motora: { ...motor, maos: { ...motor.maos, queixas: q } } })
        }
        segmento={(lado) => motor.maos[lado as "direita" | "esquerda"]}
        aoMudarSegmento={(lado, s) =>
          setFicha({ ...ficha, mapa_forca_motora: { ...motor, maos: { ...motor.maos, [lado]: s } } })
        }
      />

      <SecaoMembro
        titulo="Membros inferiores"
        prefixo="mmii"
        estrutura={estrutura}
        nervos={estrutura.nervos_membros_inferiores}
        mapaNervos={nervos.membros_inferiores}
        aoMudarNervos={(m) => mudarNervos("membros_inferiores", m)}
        acoes={estrutura.acoes_pe}
        achados={estrutura.achados_pe}
        lados={LADOS_FACE}
        queixas={motor.pes.queixas}
        aoMudarQueixas={(q) =>
          setFicha({ ...ficha, mapa_forca_motora: { ...motor, pes: { ...motor.pes, queixas: q } } })
        }
        segmento={(lado) => motor.pes[lado as "direito" | "esquerdo"]}
        aoMudarSegmento={(lado, s) =>
          setFicha({ ...ficha, mapa_forca_motora: { ...motor, pes: { ...motor.pes, [lado]: s } } })
        }
      />

      <Bloco
        titulo="Inspeção e avaliação sensitiva"
        descricao={`Registre o filamento mais leve que o paciente sentiu em cada ponto. Quem sente o ${NomeDoMonofilamento[estrutura.limiar_normal].toLowerCase()} (2 g) tem sensibilidade preservada. Garra e reabsorção são grau 2; lesão trófica ou traumática só é grau 2 quando aquela mão ou pé não sente o 2 g em algum ponto.`}
      >
        <LegendaMonofilamentos estrutura={estrutura} />
        {LADOS_MAO.map((lado) => (
          <SensibilidadeLado
            key={`mao-${lado.chave}`}
            titulo={`Mão ${lado.rotulo.toLowerCase()}`}
            prefixo={`sens-mao-${lado.chave}`}
            estrutura={estrutura}
            pontos={estrutura.pontos_mao}
            valor={sens.maos[lado.chave as "direita" | "esquerda"]}
            aoMudar={(v) =>
              setFicha({
                ...ficha,
                mapa_sensibilidade_monofilamentos: {
                  ...sens,
                  maos: { ...sens.maos, [lado.chave]: v },
                },
              })
            }
          />
        ))}
        {LADOS_FACE.map((lado) => (
          <SensibilidadeLado
            key={`pe-${lado.chave}`}
            titulo={`Pé ${lado.rotulo.toLowerCase()}`}
            prefixo={`sens-pe-${lado.chave}`}
            estrutura={estrutura}
            pontos={estrutura.pontos_pe}
            valor={sens.pes[lado.chave as "direito" | "esquerdo"]}
            aoMudar={(v) =>
              setFicha({
                ...ficha,
                mapa_sensibilidade_monofilamentos: {
                  ...sens,
                  pes: { ...sens.pes, [lado.chave]: v },
                },
              })
            }
          />
        ))}
      </Bloco>

      <Bloco titulo="Observações importantes">
        <AreaTexto
          id="observacoes"
          rotulo="Observações"
          larguraClasse="sm:col-span-6"
          value={ficha.observacoes}
          onChange={(e) => setFicha({ ...ficha, observacoes: e.target.value })}
        />
      </Bloco>

      {salvar.isError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {salvar.error.message}
        </p>
      )}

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
