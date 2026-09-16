/**
 * Formulário gerado a partir do desenho que o backend publica.
 *
 * Cada campo se descreve por um `tipo`, e este componente desenha o controle
 * correspondente. Acrescentar um campo em `vigilancia/multidisciplinar.py` o faz
 * aparecer na tela sem tocar aqui — que é o ponto: a ficha tem um dono só.
 *
 * Campos do tipo `calculado` aparecem em modo de leitura. São derivados pelo backend
 * (hoje, a renda per capita) e deixá-los editáveis permitiria gravar um valor que
 * contradiz os dados ao lado dele na mesma ficha.
 */

import { AreaTexto, Marcacao, Selecao } from "./campos";
import { Campo } from "./campos";
import type { ICampoFicha, MapaClinico } from "../types";

function comoTexto(valor: unknown): string {
  return typeof valor === "string" || typeof valor === "number" ? String(valor) : "";
}

function ValorCalculado({ campo, valor }: { campo: ICampoFicha; valor: unknown }) {
  const vazio = valor === null || valor === undefined || valor === "";
  return (
    <div className="sm:col-span-3">
      <span className="block text-sm font-medium text-slate-700">{campo.rotulo}</span>
      <output
        className={`mt-1 block rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums ${
          vazio ? "text-slate-400" : "font-semibold text-slate-900"
        }`}
      >
        {vazio ? "—" : comoTexto(valor)}
      </output>
      <p className="mt-1 text-xs text-slate-500">
        {campo.dica ?? "Calculado pelo sistema."} Não editável.
      </p>
    </div>
  );
}

export function FichaDinamica({
  campos,
  valores,
  aoMudar,
}: {
  campos: ICampoFicha[];
  valores: MapaClinico;
  aoMudar: (chave: string, valor: unknown) => void;
}) {
  return (
    <>
      {campos.map((campo) => {
        const valor = valores[campo.chave];
        const id = `ficha-${campo.chave}`;

        switch (campo.tipo) {
          case "calculado":
            return <ValorCalculado key={campo.chave} campo={campo} valor={valor} />;

          case "booleano":
            return (
              <div key={campo.chave} className="sm:col-span-3">
                <Marcacao
                  id={id}
                  rotulo={campo.rotulo}
                  dica={campo.dica}
                  checked={valor === true}
                  onChange={(e) => aoMudar(campo.chave, e.target.checked)}
                />
              </div>
            );

          case "opcao":
            return (
              <Selecao
                key={campo.chave}
                id={id}
                rotulo={campo.rotulo}
                dica={campo.dica}
                larguraClasse="sm:col-span-3"
                value={comoTexto(valor)}
                onChange={(e) => aoMudar(campo.chave, e.target.value)}
              >
                {(campo.opcoes ?? []).map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </Selecao>
            );

          case "numero":
          case "inteiro":
            return (
              <Campo
                key={campo.chave}
                id={id}
                rotulo={campo.rotulo}
                dica={campo.dica}
                type="number"
                inputMode={campo.tipo === "inteiro" ? "numeric" : "decimal"}
                step={campo.tipo === "inteiro" ? 1 : (campo.passo ?? "0.01")}
                min={campo.minimo}
                larguraClasse="sm:col-span-3"
                value={comoTexto(valor)}
                onChange={(e) => {
                  const bruto = e.target.value;
                  if (bruto === "") {
                    aoMudar(campo.chave, null);
                    return;
                  }
                  // Inteiro precisa chegar como int ao backend: a conta da renda per
                  // capita só acontece quando pessoas_no_domicilio é inteiro.
                  aoMudar(
                    campo.chave,
                    campo.tipo === "inteiro" ? Number.parseInt(bruto, 10) : Number(bruto),
                  );
                }}
              />
            );

          default:
            return (
              <AreaTexto
                key={campo.chave}
                id={id}
                rotulo={campo.rotulo}
                dica={campo.dica}
                rows={2}
                larguraClasse="sm:col-span-6"
                value={comoTexto(valor)}
                onChange={(e) => aoMudar(campo.chave, e.target.value)}
              />
            );
        }
      })}
    </>
  );
}
