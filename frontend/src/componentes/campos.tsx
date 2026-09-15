/**
 * Primitivas de formulário.
 *
 * Existem para que rótulo, foco, mensagem de erro e associação `label`/`id` sejam
 * resolvidos num lugar só. As fichas do SINAN têm dezenas de campos; repetir essa
 * marcação em cada tela seria onde a acessibilidade silenciosamente se perderia.
 *
 * Os erros chegam no formato do DRF — um array de mensagens por campo — e são
 * anunciados por `aria-describedby`, não apenas pintados de vermelho.
 */

import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const CLASSES_CONTROLE =
  "mt-1 w-full rounded-md border px-3 py-2 text-sm outline-none transition " +
  "focus:border-teal-500 focus:ring-1 focus:ring-teal-500 disabled:bg-slate-50";

interface PropsComuns {
  id: string;
  rotulo: string;
  /** Mensagens vindas do backend para este campo. */
  erro?: string[];
  dica?: string;
  larguraClasse?: string;
}

function Envolucro({
  id,
  rotulo,
  erro,
  dica,
  larguraClasse,
  obrigatorio,
  children,
}: PropsComuns & { obrigatorio?: boolean; children: ReactNode }) {
  return (
    <div className={larguraClasse}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {rotulo}
        {obrigatorio && (
          <span className="ml-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {dica !== undefined && erro === undefined && (
        <p id={`${id}-dica`} className="mt-1 text-xs text-slate-500">
          {dica}
        </p>
      )}
      {erro !== undefined && (
        <p id={`${id}-erro`} role="alert" className="mt-1 text-xs font-medium text-red-700">
          {erro.join(" ")}
        </p>
      )}
    </div>
  );
}

function descritoPor(id: string, erro?: string[], dica?: string): string | undefined {
  if (erro !== undefined) return `${id}-erro`;
  if (dica !== undefined) return `${id}-dica`;
  return undefined;
}

function borda(erro?: string[]): string {
  return erro !== undefined ? "border-red-400 bg-red-50" : "border-slate-300";
}

export function Campo({
  id,
  rotulo,
  erro,
  dica,
  larguraClasse,
  ...resto
}: PropsComuns & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Envolucro
      id={id}
      rotulo={rotulo}
      erro={erro}
      dica={dica}
      larguraClasse={larguraClasse}
      obrigatorio={resto.required}
    >
      <input
        id={id}
        aria-describedby={descritoPor(id, erro, dica)}
        aria-invalid={erro !== undefined}
        className={`${CLASSES_CONTROLE} ${borda(erro)}`}
        {...resto}
      />
    </Envolucro>
  );
}

export function Selecao({
  id,
  rotulo,
  erro,
  dica,
  larguraClasse,
  children,
  ...resto
}: PropsComuns & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Envolucro
      id={id}
      rotulo={rotulo}
      erro={erro}
      dica={dica}
      larguraClasse={larguraClasse}
      obrigatorio={resto.required}
    >
      <select
        id={id}
        aria-describedby={descritoPor(id, erro, dica)}
        aria-invalid={erro !== undefined}
        className={`${CLASSES_CONTROLE} ${borda(erro)} bg-white`}
        {...resto}
      >
        {children}
      </select>
    </Envolucro>
  );
}

export function AreaTexto({
  id,
  rotulo,
  erro,
  dica,
  larguraClasse,
  ...resto
}: PropsComuns & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Envolucro
      id={id}
      rotulo={rotulo}
      erro={erro}
      dica={dica}
      larguraClasse={larguraClasse}
      obrigatorio={resto.required}
    >
      <textarea
        id={id}
        rows={3}
        aria-describedby={descritoPor(id, erro, dica)}
        aria-invalid={erro !== undefined}
        className={`${CLASSES_CONTROLE} ${borda(erro)}`}
        {...resto}
      />
    </Envolucro>
  );
}

export function Marcacao({
  id,
  rotulo,
  dica,
  ...resto
}: { id: string; rotulo: string; dica?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex items-start gap-2">
      <input
        id={id}
        type="checkbox"
        className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-500"
        {...resto}
      />
      <label htmlFor={id} className="text-sm text-slate-700">
        {rotulo}
        {dica !== undefined && <span className="block text-xs text-slate-500">{dica}</span>}
      </label>
    </div>
  );
}

/** Agrupa campos sob um título, para quebrar fichas longas em blocos legíveis. */
export function Bloco({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <fieldset className="rounded-xl border border-slate-200 bg-white p-5">
      <legend className="px-2 text-sm font-semibold text-slate-800">{titulo}</legend>
      {descricao !== undefined && (
        <p className="mb-3 text-xs text-slate-500">{descricao}</p>
      )}
      <div className="grid gap-4 sm:grid-cols-6">{children}</div>
    </fieldset>
  );
}
