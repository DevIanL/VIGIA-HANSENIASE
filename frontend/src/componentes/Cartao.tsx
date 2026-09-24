/**
 * Cartão de contador: título, número grande e uma linha de contexto.
 *
 * Usado pelo Dashboard e pelo resumo da tela de início, que mostram os mesmos números.
 */

export function Cartao({
  titulo,
  valor,
  detalhe,
  destaque = "neutro",
}: {
  titulo: string;
  valor: number | string;
  detalhe: string;
  destaque?: "vermelho" | "amarelo" | "neutro";
}) {
  const cores = {
    vermelho: "border-red-200 bg-red-50 text-red-900",
    amarelo: "border-amber-200 bg-amber-50 text-amber-900",
    neutro: "border-slate-200 bg-white text-slate-900",
  } as const;
  return (
    <div className={`rounded-xl border p-4 ${cores[destaque]}`}>
      <div className="text-sm font-medium opacity-80">{titulo}</div>
      <div className="mt-1 text-3xl font-bold tabular-nums">{valor}</div>
      <div className="mt-1 text-xs opacity-70">{detalhe}</div>
    </div>
  );
}
