/**
 * Botão flutuante de feedback da versão de testes (ADR 08; `.context/07`, regra 3.1).
 *
 * Só existe no build da homologação: renderiza apenas se `VITE_ENABLE_FEEDBACK` for
 * exatamente `"true"` (`.env.production`). No desenvolvimento local fica desligado.
 *
 * O testador escolhe o tipo e escreve o relato; a tela anexa a rota em que ele
 * estava no momento do envio. Conta e banco o servidor preenche pela sessão — a tela
 * não sabe nem envia em qual banco o testador está.
 */

import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { ErroApi } from "../api/cliente";
import { enviarFeedback } from "../api/recursos";
import { type IErroValidacao, RotuloTipoFeedback, TipoFeedback, opcoes } from "../types";
import { AreaTexto, Selecao } from "./campos";
import { IconeFeedback } from "./icones";

const FEEDBACK_LIGADO = import.meta.env.VITE_ENABLE_FEEDBACK === "true";

export function BotaoFeedback() {
  if (!FEEDBACK_LIGADO) return null;
  return <PainelFeedback />;
}

function PainelFeedback() {
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoFeedback>(TipoFeedback.ERRO);
  const [mensagem, setMensagem] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [erros, setErros] = useState<IErroValidacao>({});
  const [falha, setFalha] = useState<string | null>(null);

  const envio = useMutation({
    // A rota é lida no clique, e não na abertura: é a tela que o testador está vendo.
    mutationFn: () => enviarFeedback({ tipo, mensagem, rota_atual: window.location.pathname }),
    onSuccess: () => {
      setEnviado(true);
      setMensagem("");
    },
    onError: (e) => {
      if (e instanceof ErroApi && e.errosDeCampo !== null) {
        setErros(e.errosDeCampo);
        return;
      }
      setFalha(e instanceof ErroApi ? e.message : "Não foi possível enviar o feedback.");
    },
  });

  useEffect(() => {
    if (!aberto) return;
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Escape") setAberto(false);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  function abrir() {
    // O rascunho não enviado e o tipo continuam; o resultado do envio anterior, não.
    setEnviado(false);
    setErros({});
    setFalha(null);
    setAberto(true);
  }

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErros({});
    setFalha(null);
    envio.mutate();
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-teal-800"
      >
        <IconeFeedback />
        Feedback
      </button>

      {aberto && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-4 sm:items-center"
          onClick={() => setAberto(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-titulo"
            onClick={(evento) => evento.stopPropagation()}
            className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl"
          >
            <h2 id="feedback-titulo" className="text-lg font-semibold text-slate-900">
              Enviar feedback
            </h2>

            {enviado ? (
              <div className="mt-3 space-y-4">
                <p
                  role="status"
                  className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-800"
                >
                  Obrigado! Seu feedback foi registrado.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEnviado(false)}
                    className="rounded-md px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    Enviar outro
                  </button>
                  <button
                    type="button"
                    onClick={() => setAberto(false)}
                    className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={enviar} className="mt-1 space-y-4">
                <p className="text-sm text-slate-600">
                  Conte o que encontrou nesta tela. O endereço da tela (
                  <code className="text-xs">{window.location.pathname}</code>) e o seu usuário
                  vão junto.
                </p>

                <Selecao
                  id="feedback-tipo"
                  rotulo="Tipo"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoFeedback)}
                  erro={erros.tipo}
                  required
                >
                  {opcoes(RotuloTipoFeedback).map((o) => (
                    <option key={o.valor} value={o.valor}>
                      {o.rotulo}
                    </option>
                  ))}
                </Selecao>

                <AreaTexto
                  id="feedback-mensagem"
                  rotulo="Mensagem"
                  rows={5}
                  maxLength={5000}
                  value={mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                  erro={erros.mensagem}
                  placeholder="O que aconteceu, o que você esperava, ou a sua sugestão."
                  autoFocus
                  required
                />

                {falha !== null && (
                  <p
                    role="alert"
                    className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"
                  >
                    {falha}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setAberto(false)}
                    className="rounded-md px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={envio.isPending || mensagem.trim() === ""}
                    className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {envio.isPending ? "Enviando…" : "Enviar"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
