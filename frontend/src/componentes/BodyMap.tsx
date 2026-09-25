/**
 * Body map dermatológico — o "bonequinho" onde se marcam as lesões.
 *
 * Três decisões sustentam este componente:
 *
 * 1. **A figura é SVG desenhado em código**, não imagem. Escala em qualquer tela sem
 *    borrar, não depende de arquivo externo e cada região é um elemento clicável com
 *    nome próprio.
 * 2. **As coordenadas são normalizadas de 0 a 1** sobre a tela inteira, que contém as
 *    duas vistas lado a lado. Frente ocupa a metade esquerda, costas a direita — por
 *    isso a própria coordenada já diz de que lado do corpo a lesão está, sem precisar
 *    de uma coluna extra no banco. E, sendo relativa, a marca não escorrega quando a
 *    janela muda de tamanho.
 * 3. **A lateralidade é a do paciente, não a de quem olha.** Na vista frontal o lado
 *    direito do paciente aparece à esquerda da tela; na vista posterior, à direita.
 *    Trocar isso registraria a lesão no membro errado.
 */

import type { MouseEvent } from "react";

import { RotuloTipoLesao, Sensibilidade, type ILesao } from "../types";

const LARGURA = 200;
const ALTURA = 215;

interface IRegiao {
  nome: string;
  forma: "rect" | "ellipse";
  /** rect: canto superior esquerdo. ellipse: centro. */
  x: number;
  y: number;
  /** rect: largura e altura. ellipse: raios. */
  w: number;
  h: number;
}

function construirFigura(cx: number, vista: "FRENTE" | "COSTAS"): IRegiao[] {
  // Deslocamento horizontal do lado DIREITO do paciente na tela.
  const d = vista === "FRENTE" ? -1 : 1;
  const e = -d;
  const frente = vista === "FRENTE";
  const pos = frente ? "" : " (posterior)";

  const membro = (lado: number, nomeLado: "direito" | "esquerdo"): IRegiao[] => {
    const a = nomeLado === "direito" ? "direito" : "esquerdo";
    const fem = nomeLado === "direito" ? "direita" : "esquerda";
    return [
      { nome: `Braço ${a}${pos}`, forma: "rect", x: cx + lado * 23 - 5.5, y: 46, w: 11, h: 36 },
      { nome: `Antebraço ${a}${pos}`, forma: "rect", x: cx + lado * 25 - 5, y: 82, w: 10, h: 32 },
      {
        nome: frente ? `Mão ${fem} (palma)` : `Mão ${fem} (dorso)`,
        forma: "ellipse",
        x: cx + lado * 26,
        y: 122,
        w: 7,
        h: 9,
      },
      { nome: `Coxa ${fem}${pos}`, forma: "rect", x: cx + lado * 10 - 8.5, y: 118, w: 17, h: 40 },
      { nome: `Perna ${fem}${pos}`, forma: "rect", x: cx + lado * 10 - 6.5, y: 158, w: 13, h: 36 },
      {
        nome: frente ? `Pé ${a} (dorso)` : `Pé ${a} (planta)`,
        forma: "ellipse",
        x: cx + lado * 10,
        y: 200,
        w: 8.5,
        h: 6,
      },
    ];
  };

  return [
    {
      nome: frente ? "Face" : "Crânio (posterior)",
      forma: "ellipse",
      x: cx,
      y: 20,
      w: 13,
      h: 16,
    },
    { nome: frente ? "Pescoço" : "Nuca", forma: "rect", x: cx - 6, y: 36, w: 12, h: 8 },
    { nome: frente ? "Tórax" : "Dorso", forma: "rect", x: cx - 22, y: 44, w: 44, h: 32 },
    {
      nome: frente ? "Abdome" : "Região lombar",
      forma: "rect",
      x: cx - 20,
      y: 76,
      w: 40,
      h: 26,
    },
    { nome: frente ? "Quadril" : "Glúteos", forma: "rect", x: cx - 20, y: 102, w: 40, h: 16 },
    ...membro(d, "direito"),
    ...membro(e, "esquerdo"),
  ];
}

const REGIOES: IRegiao[] = [
  ...construirFigura(52, "FRENTE"),
  ...construirFigura(148, "COSTAS"),
];

/** Cor da marca pela pior sensibilidade registrada — o achado que mais importa. */
function corDaMarca(lesao: ILesao): string {
  const testes = [
    lesao.sensibilidade_termica,
    lesao.sensibilidade_dolorosa,
    lesao.sensibilidade_tatil,
  ];
  if (testes.includes(Sensibilidade.AUSENTE)) return "#dc2626";
  if (testes.includes(Sensibilidade.DIMINUIDA)) return "#f59e0b";
  if (testes.every((t) => t === Sensibilidade.NAO_TESTADA)) return "#64748b";
  return "#0d9488";
}

/** A região em edição fica pintada: é o retorno de que o clique foi registrado. */
function classeDaRegiao(ativa: boolean): string {
  return ativa
    ? "fill-teal-100 stroke-teal-600"
    : "fill-slate-100 stroke-slate-300 hover:fill-teal-50";
}

interface IPonto {
  x: number;
  y: number;
  regiao: string;
}

export function BodyMap({
  lesoes,
  selecionada,
  aoMarcar,
  aoSelecionar,
  pendente = null,
  regiaoAtiva = null,
  somenteLeitura = false,
}: {
  lesoes: ILesao[];
  selecionada: string | null;
  aoMarcar: (ponto: IPonto) => void;
  aoSelecionar: (id: string) => void;
  /** Lesão em edição que ainda não foi gravada — sem isto ela seria invisível no mapa. */
  pendente?: IPonto | null;
  regiaoAtiva?: string | null;
  somenteLeitura?: boolean;
}) {
  function clicar(evento: MouseEvent<SVGSVGElement>) {
    if (somenteLeitura) return;
    const regiao = (evento.target as SVGElement).dataset.regiao;
    if (regiao === undefined) return; // clique no fundo, fora do corpo

    const caixa = evento.currentTarget.getBoundingClientRect();
    aoMarcar({
      x: Number(((evento.clientX - caixa.left) / caixa.width).toFixed(4)),
      y: Number(((evento.clientY - caixa.top) / caixa.height).toFixed(4)),
      regiao,
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex justify-around text-xs font-semibold uppercase tracking-wide text-slate-500">
        <span>Frente</span>
        <span>Costas</span>
      </div>

      <svg
        viewBox={`0 0 ${LARGURA} ${ALTURA}`}
        className={`w-full ${somenteLeitura ? "" : "cursor-crosshair"}`}
        onClick={clicar}
        role="img"
        aria-label="Mapa corporal para marcação de lesões, vistas frontal e posterior"
      >
        {REGIOES.map((r) => {
          const ativa = r.nome === regiaoAtiva;
          return r.forma === "rect" ? (
            <rect
              key={r.nome}
              data-regiao={r.nome}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx={4}
              className={classeDaRegiao(ativa)}
              strokeWidth={ativa ? 1.4 : 0.8}
            >
              <title>{r.nome}</title>
            </rect>
          ) : (
            <ellipse
              key={r.nome}
              data-regiao={r.nome}
              cx={r.x}
              cy={r.y}
              rx={r.w}
              ry={r.h}
              className={classeDaRegiao(ativa)}
              strokeWidth={ativa ? 1.4 : 0.8}
            >
              <title>{r.nome}</title>
            </ellipse>
          );
        })}

        {lesoes.map((lesao, indice) => {
          const ativa = lesao.id_lesao === selecionada;
          return (
            <g
              key={lesao.id_lesao}
              transform={`translate(${lesao.coordenada_x * LARGURA} ${lesao.coordenada_y * ALTURA})`}
              onClick={(e) => {
                e.stopPropagation();
                aoSelecionar(lesao.id_lesao);
              }}
              className="cursor-pointer"
            >
              <circle
                r={ativa ? 6 : 4.5}
                fill={corDaMarca(lesao)}
                stroke={ativa ? "#0f172a" : "#ffffff"}
                strokeWidth={ativa ? 1.5 : 1}
              />
              <text
                textAnchor="middle"
                dy={1.8}
                fontSize={5}
                fill="#ffffff"
                fontWeight="bold"
                pointerEvents="none"
              >
                {indice + 1}
              </text>
              <title>
                {`${indice + 1}. ${RotuloTipoLesao[lesao.tipo_lesao]} — ${lesao.regiao_anatomica}`}
              </title>
            </g>
          );
        })}

        {pendente !== null && (
          <g
            transform={`translate(${pendente.x * LARGURA} ${pendente.y * ALTURA})`}
            pointerEvents="none"
          >
            {/* Anel pulsante: chama o olho para o ponto recém-clicado. */}
            <circle r={5} fill="none" stroke="#0d9488" strokeWidth={1.2} strokeDasharray="2 1.5">
              <animate attributeName="r" values="5;9;5" dur="1.6s" repeatCount="indefinite" />
              <animate
                attributeName="opacity"
                values="1;0.2;1"
                dur="1.6s"
                repeatCount="indefinite"
              />
            </circle>
            <circle r={4.5} fill="#0d9488" stroke="#ffffff" strokeWidth={1} />
            <text
              textAnchor="middle"
              dy={2.2}
              fontSize={7}
              fill="#ffffff"
              fontWeight="bold"
            >
              +
            </text>
            <title>{`Nova lesão — ${pendente.regiao}`}</title>
          </g>
        )}
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
        <span className="font-medium">Cor da marca:</span>
        {pendente !== null && (
          <span className="inline-flex items-center gap-1.5 font-medium text-teal-700">
            <span
              className="inline-block h-2.5 w-2.5 animate-pulse rounded-full ring-2 ring-teal-600 ring-offset-1"
              style={{ backgroundColor: "#0d9488" }}
              aria-hidden="true"
            />
            nova lesão (não gravada)
          </span>
        )}
        {[
          ["#dc2626", "sensibilidade ausente"],
          ["#f59e0b", "sensibilidade diminuída"],
          ["#0d9488", "sensibilidade preservada"],
          ["#64748b", "não testada"],
        ].map(([cor, texto]) => (
          <span key={texto} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: cor }}
              aria-hidden="true"
            />
            {texto}
          </span>
        ))}
      </div>
    </div>
  );
}
