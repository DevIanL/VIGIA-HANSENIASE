/**
 * Gráficos do Dashboard.
 *
 * Duas formas bastam para o painel: barras horizontais para distribuição por categoria
 * (rótulos longos como "Demanda espontânea" cabem no eixo) e barras empilhadas para a
 * série mensal PB × MB. Toda a conta chega pronta do backend — aqui só se desenha.
 *
 * Cores: série única em azul; PB × MB em azul e laranja, par validado para daltonismo
 * (ΔE 24,7 no pior caso). Texto nunca usa a cor da série. Cada gráfico tem a tabela
 * equivalente num `<details>`, para quem não lê cor ou prefere o número.
 */

import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { IFatia, IPontoSerieMensal } from "../../types";

const COR_SERIE_1 = "#2a78d6";
const COR_SERIE_2 = "#eb6834";
const COR_GRADE = "#e2e8f0";
const COR_EIXO = "#64748b";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** `"2026-01"` → `"jan/26"`. */
function rotuloMes(mes: string): string {
  const [ano, m] = mes.split("-");
  return `${MESES[Number(m) - 1]}/${ano.slice(2)}`;
}

function Painel({
  titulo,
  subtitulo,
  children,
  tabela,
}: {
  titulo: string;
  subtitulo?: string;
  children: React.ReactNode;
  tabela: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="font-semibold text-slate-900">{titulo}</h3>
      {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
      <div className="mt-3">{children}</div>
      <details className="mt-2 text-xs text-slate-600">
        <summary className="cursor-pointer select-none text-slate-500 hover:text-slate-700">
          Ver tabela
        </summary>
        <div className="mt-2 overflow-x-auto">{tabela}</div>
      </details>
    </section>
  );
}

function Vazio() {
  return (
    <p className="flex h-24 items-center justify-center text-sm text-slate-400">
      Sem registros no período.
    </p>
  );
}

function TabelaFatias({ fatias }: { fatias: IFatia[] }) {
  return (
    <table className="w-full">
      <tbody className="divide-y divide-slate-100">
        {fatias.map((f) => (
          <tr key={f.chave}>
            <td className="py-1 pr-3">{f.rotulo}</td>
            <td className="py-1 text-right tabular-nums">{f.total}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Distribuição de uma série só, em barras horizontais com o valor na ponta. */
export function GraficoBarras({
  titulo,
  subtitulo,
  fatias,
  larguraRotulo = 150,
}: {
  titulo: string;
  subtitulo?: string;
  fatias: IFatia[];
  larguraRotulo?: number;
}) {
  const vazio = fatias.every((f) => f.total === 0);
  return (
    <Painel titulo={titulo} subtitulo={subtitulo} tabela={<TabelaFatias fatias={fatias} />}>
      {vazio ? (
        <Vazio />
      ) : (
        <ResponsiveContainer width="100%" height={fatias.length * 30 + 16}>
          <BarChart data={fatias} layout="vertical" margin={{ top: 0, right: 32, bottom: 0, left: 0 }}>
            <CartesianGrid horizontal={false} stroke={COR_GRADE} />
            <XAxis type="number" allowDecimals={false} hide />
            <YAxis
              type="category"
              dataKey="rotulo"
              width={larguraRotulo}
              tick={{ fontSize: 12, fill: COR_EIXO }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              formatter={(valor) => [valor, "Total"]}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Bar dataKey="total" fill={COR_SERIE_1} barSize={14} radius={[0, 4, 4, 0]}>
              <LabelList
                dataKey="total"
                position="right"
                style={{ fontSize: 12, fill: "#334155" }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      )}
    </Painel>
  );
}

/** Notificações por mês, PB e MB empilhados. */
export function GraficoSerieMensal({ serie }: { serie: IPontoSerieMensal[] }) {
  const vazio = serie.every((p) => p.PB + p.MB === 0);
  return (
    <Painel
      titulo="Notificações por mês"
      subtitulo="Paucibacilar (PB) e multibacilar (MB)"
      tabela={
        <table className="w-full">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 text-left font-medium">Mês</th>
              <th className="py-1 text-right font-medium">PB</th>
              <th className="py-1 text-right font-medium">MB</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {serie.map((p) => (
              <tr key={p.mes}>
                <td className="py-1">{rotuloMes(p.mes)}</td>
                <td className="py-1 text-right tabular-nums">{p.PB}</td>
                <td className="py-1 text-right tabular-nums">{p.MB}</td>
              </tr>
            ))}
          </tbody>
        </table>
      }
    >
      {vazio ? (
        <Vazio />
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={serie} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke={COR_GRADE} />
            <XAxis
              dataKey="mes"
              tickFormatter={rotuloMes}
              tick={{ fontSize: 12, fill: COR_EIXO }}
              tickLine={false}
              axisLine={{ stroke: COR_GRADE }}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: COR_EIXO }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9" }}
              labelFormatter={(mes) => rotuloMes(String(mes))}
              contentStyle={{ fontSize: 12, borderRadius: 8 }}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: "#334155" }} />
            <Bar dataKey="PB" stackId="c" fill={COR_SERIE_1} stroke="#ffffff" strokeWidth={1} maxBarSize={28} />
            <Bar
              dataKey="MB"
              stackId="c"
              fill={COR_SERIE_2}
              stroke="#ffffff"
              strokeWidth={1}
              maxBarSize={28}
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      )}
    </Painel>
  );
}
