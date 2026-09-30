/**
 * Inspeção e avaliação sensitiva da ANS: o desenho das mãos ou dos pés, direito e
 * esquerdo, com os pontos do formulário oficial (`.context/images/`).
 *
 * Os pontos vêm de `GET /api/ans/estrutura/` com a posição (x, y de 0 a 1) sobre o
 * desenho do lado direito — o esquerdo é o espelho. Os contornos abaixo usam o
 * viewBox 100×120 que `PONTOS_MAO`/`PONTOS_PE` em `vigilancia/ans.py` pressupõem:
 * mexer num lado exige conferir o outro.
 *
 * - **Clique num ponto** abre o menu com as cores do monofilamento e "não testado"; o
 *   ponto passa a mostrar a marcação oficial (preenchido, X vermelho, círculo vermelho).
 * - **Clique numa área vazia** abre o menu de anotações (garras, reabsorção, lesões),
 *   gravadas onde se clicou. Clique numa anotação a remove.
 *
 * O grau não é calculado aqui. O único julgamento local é o aviso de lesão sem perda
 * de sensibilidade, que só explica por que o grau devolvido pelo servidor não subiu.
 */

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import {
  MarcacaoDoMonofilamento,
  NomeDoMonofilamento,
  type IAnotacaoANS,
  type IEstruturaANS,
  type IPontoSensitivo,
  type ISensibilidadeLado,
  type Monofilamento,
} from "../../types";
import { DicaCriterio } from "./CriteriosGIF";

type Segmento = "mao" | "pe";

/* --------------------------------------------------------------- Desenhos */

/** Mão direita, palma de frente, dedos para baixo e polegar à esquerda. */
function FormasMao() {
  return (
    <>
      <rect x={29} y={-4} width={49} height={66} rx={9} />
      <rect x={29} y={50} width={11} height={56} rx={5.5} />
      <rect x={41.5} y={52} width={11} height={62} rx={5.5} />
      <rect x={54} y={52} width={11} height={56} rx={5.5} />
      <rect x={66.5} y={50} width={10} height={44} rx={5} />
      <rect x={-6} y={0} width={12} height={40} rx={6} transform="translate(33 22) rotate(30)" />
    </>
  );
}

/** Pé direito, planta de frente, dedos para cima e hálux à direita. */
function FormasPe() {
  return (
    <>
      <path d="M30 30 C18 38 18 55 26 70 C30 82 30 95 34 105 C38 118 64 120 68 106 C72 92 66 80 70 64 C74 52 84 40 80 28 C76 18 40 18 30 30 Z" />
      <ellipse cx={72} cy={15} rx={9} ry={11} />
      <ellipse cx={57.5} cy={11} rx={5} ry={7} />
      <ellipse cx={46} cy={12.5} rx={5} ry={6.5} />
      <ellipse cx={36} cy={17} rx={4.5} ry={6} />
      <ellipse cx={27.5} cy={24} rx={4} ry={5.5} />
    </>
  );
}

/**
 * Silhueta desenhada duas vezes: primeiro só o traço grosso, depois o preenchimento
 * branco por cima. As formas sobrepostas viram um contorno único, sem linhas internas.
 */
function Silhueta({ segmento, espelhar }: { segmento: Segmento; espelhar: boolean }) {
  const Formas = segmento === "mao" ? FormasMao : FormasPe;
  return (
    <svg
      viewBox="0 0 100 120"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <g transform={espelhar ? "translate(100 0) scale(-1 1)" : undefined}>
        <g fill="none" stroke="#64748b" strokeWidth={3} strokeLinejoin="round">
          <Formas />
        </g>
        <g fill="#ffffff">
          <Formas />
        </g>
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------- Marcações */

type Marca = (typeof MarcacaoDoMonofilamento)[Monofilamento];

/** Círculo com a marcação oficial do filamento; branco = não testado. */
export function IndicadorPonto({
  marca,
  tamanho = 12,
  dorsal = false,
}: {
  marca: Marca | null;
  tamanho?: number;
  dorsal?: boolean;
}) {
  const tracejado = dorsal ? "2.5 2" : undefined;
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 20 20" aria-hidden="true">
      {marca === null ? (
        <circle cx={10} cy={10} r={8} fill="#fff" stroke="#334155" strokeWidth={1.8} strokeDasharray={tracejado} />
      ) : marca.forma === "preenchido" ? (
        <circle cx={10} cy={10} r={8} fill={marca.cor} stroke="#1e293b" strokeWidth={1} strokeDasharray={tracejado} />
      ) : marca.forma === "contorno" ? (
        <circle cx={10} cy={10} r={7.5} fill="#fff" stroke={marca.cor} strokeWidth={3} />
      ) : (
        <>
          <circle cx={10} cy={10} r={8} fill="#fff" stroke="#334155" strokeWidth={1.2} strokeDasharray={tracejado} />
          <path d="M5 5l10 10M15 5L5 15" stroke={marca.cor} strokeWidth={3} strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Símbolos do formulário: M, R, triângulo tracejado, estrela e X. */
export function SimboloAnotacao({ tipo, tamanho = 18 }: { tipo: string; tamanho?: number }) {
  const cor = "#b45309";
  let desenho: ReactNode;
  switch (tipo) {
    case "GARRA_MOVEL":
    case "GARRA_RIGIDA":
      desenho = (
        <text x={10} y={15} textAnchor="middle" fontSize={15} fontWeight={800} fill={cor}>
          {tipo === "GARRA_MOVEL" ? "M" : "R"}
        </text>
      );
      break;
    case "REABSORCAO":
      desenho = (
        <path d="M10 2.5L18 17H2Z" fill="none" stroke={cor} strokeWidth={2} strokeDasharray="3 2" strokeLinejoin="round" />
      );
      break;
    case "LESAO_TROFICA":
      desenho = (
        <path
          d="M10 1.5l2.4 5.6 6 .5-4.6 4 1.4 6-5.2-3.2-5.2 3.2 1.4-6-4.6-4 6-.5z"
          fill={cor}
        />
      );
      break;
    default:
      desenho = <path d="M3.5 3.5l13 13M16.5 3.5l-13 13" stroke={cor} strokeWidth={3} strokeLinecap="round" />;
  }
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 20 20" aria-hidden="true">
      {desenho}
    </svg>
  );
}

export function LegendaSensitiva({ estrutura }: { estrutura: IEstruturaANS }) {
  return (
    <div className="space-y-1.5 text-xs text-slate-600">
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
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
        <li className="flex items-center gap-1">
          <IndicadorPonto marca={null} dorsal />
          ponto dorsal
        </li>
      </ul>
      <ul className="flex flex-wrap gap-x-4 gap-y-1">
        {estrutura.anotacoes.map((a) => (
          <li key={a.chave} className="flex items-center gap-1">
            <SimboloAnotacao tipo={a.chave} tamanho={14} />
            {a.rotulo}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ Menu */

type Alvo =
  | { tipo: "ponto"; ponto: IPontoSensitivo }
  | { tipo: "nova-anotacao" }
  | { tipo: "anotacao"; indice: number };

interface IMenuAberto {
  lado: string;
  alvo: Alvo;
  /** Posição na tela do lado, de 0 a 1 — onde o menu se ancora. */
  x: number;
  y: number;
  /** Quem abriu o menu recebe o foco de volta ao fechar. */
  origem: HTMLElement | null;
}

function Menu({
  menu,
  titulo,
  aoFechar,
  children,
}: {
  menu: IMenuAberto;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, []);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") aoFechar();
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  // Abre para o lado com mais espaço, para não sair da caixa do desenho.
  const horizontal = menu.x > 0.55 ? "-100%" : "0%";
  const vertical = menu.y > 0.55 ? "calc(-100% - 14px)" : "14px";

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={titulo}
      data-menu-sensitivo
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${menu.x * 100}%`,
        top: `${menu.y * 100}%`,
        transform: `translate(${horizontal}, ${vertical})`,
      }}
      className="absolute z-20 w-56 rounded-lg border border-slate-200 bg-white p-1.5 text-sm shadow-lg"
    >
      <p className="px-2 pb-1 pt-0.5 text-xs font-semibold text-slate-500">{titulo}</p>
      {children}
    </div>
  );
}

function ItemMenu({
  ativo = false,
  aoEscolher,
  children,
}: {
  ativo?: boolean;
  aoEscolher: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={ativo}
      onClick={aoEscolher}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition hover:bg-slate-100 focus:bg-slate-100 focus:outline-none ${
        ativo ? "font-semibold text-teal-800" : "text-slate-700"
      }`}
    >
      {children}
    </button>
  );
}

/* --------------------------------------------------------- Um lado (D/E) */

function DesenhoLado({
  segmento,
  rotulo,
  espelhar,
  estrutura,
  pontos,
  valor,
  menu,
  abrirMenu,
}: {
  segmento: Segmento;
  rotulo: string;
  espelhar: boolean;
  estrutura: IEstruturaANS;
  pontos: IPontoSensitivo[];
  valor: ISensibilidadeLado;
  menu: ReactNode;
  abrirMenu: (
    alvo: Alvo,
    x: number,
    y: number,
    origem: HTMLElement | null,
    instante: number,
  ) => void;
}) {
  const nomeDaAnotacao = (tipo: string) =>
    estrutura.anotacoes.find((a) => a.chave === tipo)?.rotulo ?? tipo;

  function clicarNoDesenho(evento: MouseEvent<HTMLDivElement>) {
    const caixa = evento.currentTarget.getBoundingClientRect();
    abrirMenu(
      { tipo: "nova-anotacao" },
      (evento.clientX - caixa.left) / caixa.width,
      (evento.clientY - caixa.top) / caixa.height,
      null,
      evento.timeStamp,
    );
  }

  return (
    <div className="flex flex-col items-center">
      <div className="mb-1 w-full border-b border-slate-200 pb-1 text-center text-sm font-bold text-slate-700">
        {rotulo}
      </div>
      <div
        onClick={clicarNoDesenho}
        className="relative w-full max-w-[15rem] cursor-crosshair select-none"
        style={{ aspectRatio: "100 / 120" }}
      >
        <Silhueta segmento={segmento} espelhar={espelhar} />

        {valor.anotacoes.map((anotacao: IAnotacaoANS, indice) => {
          const x = anotacao.x ?? 0.5;
          const y = anotacao.y ?? 0.5;
          return (
            <button
              key={`${anotacao.tipo}-${indice}`}
              type="button"
              aria-label={`${nomeDaAnotacao(anotacao.tipo)} — ${rotulo}. Clique para remover.`}
              title={nomeDaAnotacao(anotacao.tipo)}
              onClick={(e) => {
                e.stopPropagation();
                abrirMenu({ tipo: "anotacao", indice }, x, y, e.currentTarget, e.timeStamp);
              }}
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <SimboloAnotacao tipo={anotacao.tipo} />
            </button>
          );
        })}

        {pontos.map((ponto) => {
          const cor = valor.pontos[ponto.chave] ?? null;
          const x = espelhar ? 1 - ponto.x : ponto.x;
          const descricao = cor === null ? "não testado" : NomeDoMonofilamento[cor];
          return (
            <button
              key={ponto.chave}
              type="button"
              aria-label={`${ponto.rotulo} (${rotulo}): ${descricao}`}
              title={`${ponto.rotulo}${ponto.dorsal ? " — dorsal" : ""} · ${descricao}`}
              onClick={(e) => {
                e.stopPropagation();
                abrirMenu({ tipo: "ponto", ponto }, x, ponto.y, e.currentTarget, e.timeStamp);
              }}
              style={{ left: `${x * 100}%`, top: `${ponto.y * 100}%` }}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition hover:scale-125 focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <IndicadorPonto
                marca={cor === null ? null : MarcacaoDoMonofilamento[cor]}
                tamanho={20}
                dorsal={ponto.dorsal}
              />
            </button>
          );
        })}

        {menu}
      </div>
      <button
        type="button"
        onClick={(e) =>
          abrirMenu({ tipo: "nova-anotacao" }, 0.5, 0.5, e.currentTarget, e.timeStamp)
        }
        className="mt-1 text-xs text-slate-500 underline hover:text-slate-800"
      >
        Adicionar anotação
      </button>
    </div>
  );
}

/* ------------------------------------------------------------ Componente */

export interface ILadoSensitivo {
  chave: string;
  /** "D" ou "E", como no cabeçalho do formulário. */
  rotulo: string;
  valor: ISensibilidadeLado;
}

/** Lesão marcada numa mão/pé que sente o 2 g em todos os pontos testados. */
function lesaoSemPerdaDeSensibilidade(estrutura: IEstruturaANS, valor: ISensibilidadeLado) {
  const lesoes = new Set(estrutura.anotacoes.filter((a) => !a.grau_2_direto).map((a) => a.chave));
  if (!valor.anotacoes.some((a) => lesoes.has(a.tipo))) return false;
  const ordem = estrutura.monofilamentos.map((m) => m.chave);
  const corte = ordem.indexOf(estrutura.limiar_normal);
  return !Object.values(valor.pontos).some((cor) => cor !== null && ordem.indexOf(cor) > corte);
}

export function MapaSensitivo({
  titulo,
  segmento,
  estrutura,
  lados,
  aoMudar,
}: {
  titulo: string;
  segmento: Segmento;
  estrutura: IEstruturaANS;
  /** Direito primeiro, esquerdo depois (espelhado). */
  lados: [ILadoSensitivo, ILadoSensitivo];
  aoMudar: (lado: string, valor: ISensibilidadeLado) => void;
}) {
  const [menu, setMenu] = useState<IMenuAberto | null>(null);
  // O clique no vazio que fecha um menu não deve, no mesmo gesto, abrir o de anotação.
  const fechouPorFora = useRef(0);
  const pontos = segmento === "mao" ? estrutura.pontos_mao : estrutura.pontos_pe;
  const nomeSegmento = segmento === "mao" ? "mão" : "pé";

  // Clique fora fecha o menu.
  useEffect(() => {
    if (menu === null) return;
    function aoPressionar(evento: globalThis.MouseEvent) {
      const alvo = evento.target as HTMLElement | null;
      if (alvo?.closest("[data-menu-sensitivo]")) return;
      fechouPorFora.current = evento.timeStamp;
      setMenu(null);
    }
    document.addEventListener("mousedown", aoPressionar);
    return () => document.removeEventListener("mousedown", aoPressionar);
  }, [menu]);

  function fechar() {
    menu?.origem?.focus();
    setMenu(null);
  }

  function menuDoLado(lado: ILadoSensitivo): ReactNode {
    if (menu === null || menu.lado !== lado.chave) return null;
    const { alvo } = menu;
    const trocar = (valor: ISensibilidadeLado) => {
      aoMudar(lado.chave, valor);
      fechar();
    };

    if (alvo.tipo === "ponto") {
      const atual = lado.valor.pontos[alvo.ponto.chave] ?? null;
      const marcar = (cor: Monofilamento | null) =>
        trocar({ ...lado.valor, pontos: { ...lado.valor.pontos, [alvo.ponto.chave]: cor } });
      return (
        <Menu
          menu={menu}
          titulo={`${alvo.ponto.rotulo}${alvo.ponto.dorsal ? " (dorsal)" : ""} — nervo ${alvo.ponto.nervo}`}
          aoFechar={fechar}
        >
          {estrutura.monofilamentos.map((m) => (
            <ItemMenu key={m.chave} ativo={atual === m.chave} aoEscolher={() => marcar(m.chave)}>
              <IndicadorPonto marca={MarcacaoDoMonofilamento[m.chave]} tamanho={16} />
              <span className="flex-1">{NomeDoMonofilamento[m.chave]}</span>
              <span className="text-xs text-slate-500">{m.rotulo}</span>
            </ItemMenu>
          ))}
          <ItemMenu ativo={atual === null} aoEscolher={() => marcar(null)}>
            <IndicadorPonto marca={null} tamanho={16} />
            <span className="flex-1">Não testado</span>
          </ItemMenu>
        </Menu>
      );
    }

    if (alvo.tipo === "nova-anotacao") {
      return (
        <Menu menu={menu} titulo="Anotar neste local" aoFechar={fechar}>
          {estrutura.anotacoes.map((a) => (
            <ItemMenu
              key={a.chave}
              aoEscolher={() =>
                trocar({
                  ...lado.valor,
                  anotacoes: [
                    ...lado.valor.anotacoes,
                    { tipo: a.chave, x: Number(menu.x.toFixed(3)), y: Number(menu.y.toFixed(3)) },
                  ],
                })
              }
            >
              <SimboloAnotacao tipo={a.chave} tamanho={16} />
              <span className="flex-1">{a.rotulo}</span>
            </ItemMenu>
          ))}
        </Menu>
      );
    }

    const anotacao = lado.valor.anotacoes[alvo.indice];
    const nome =
      estrutura.anotacoes.find((a) => a.chave === anotacao?.tipo)?.rotulo ?? anotacao?.tipo;
    return (
      <Menu menu={menu} titulo={nome ?? "Anotação"} aoFechar={fechar}>
        <ItemMenu
          aoEscolher={() =>
            trocar({
              ...lado.valor,
              anotacoes: lado.valor.anotacoes.filter((_, i) => i !== alvo.indice),
            })
          }
        >
          <span className="flex-1 text-red-700">Remover anotação</span>
        </ItemMenu>
        <ItemMenu aoEscolher={fechar}>
          <span className="flex-1">Manter</span>
        </ItemMenu>
      </Menu>
    );
  }

  return (
    <div className="space-y-2 sm:col-span-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
        {titulo}
        <DicaCriterio estrutura={estrutura} segmento={segmento === "mao" ? "maos" : "pes"} />
      </h3>
      <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
        {lados.map((lado, i) => (
          <DesenhoLado
            key={lado.chave}
            segmento={segmento}
            rotulo={lado.rotulo}
            espelhar={i === 1}
            estrutura={estrutura}
            pontos={pontos}
            valor={lado.valor}
            menu={menuDoLado(lado)}
            abrirMenu={(alvo, x, y, origem, instante) => {
              const cliqueNoVazio = alvo.tipo === "nova-anotacao" && origem === null;
              // Mesmo gesto: o mousedown que fechou e o click que chega logo depois.
              if (cliqueNoVazio && instante - fechouPorFora.current < 600) return;
              setMenu({ lado: lado.chave, alvo, x, y, origem });
            }}
          />
        ))}
      </div>
      {lados
        .filter((lado) => lesaoSemPerdaDeSensibilidade(estrutura, lado.valor))
        .map((lado) => (
          <p key={lado.chave} className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Lado {lado.rotulo}: a lesão não entra no grau — esta {nomeSegmento} sente o 2 g em
            todos os pontos testados.
          </p>
        ))}
    </div>
  );
}
