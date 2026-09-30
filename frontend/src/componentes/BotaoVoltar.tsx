/**
 * "Voltar" das telas internas (detalhe de paciente, triagem, avaliação de um paciente).
 *
 * Volta pelo histórico, e não para a lista pai: assim a tela anterior reaparece com os
 * filtros que estavam na URL, e quem veio do Dashboard volta ao Dashboard. Sem entrada
 * anterior no app (link aberto direto), cai na lista de origem — o primeiro segmento da rota.
 *
 * As telas do menu lateral têm um segmento só e não mostram o botão: são o ponto de partida.
 */

import { useLocation, useNavigate } from "react-router-dom";

import { IconeVoltar } from "./icones";

export function BotaoVoltar() {
  const local = useLocation();
  const navegar = useNavigate();

  const segmentos = local.pathname.split("/").filter(Boolean);
  if (segmentos.length < 2) return null;

  function voltar() {
    // "default" é a chave da primeira entrada que o roteador viu nesta aba.
    if (local.key !== "default") {
      void navegar(-1);
    } else {
      void navegar(`/${segmentos[0]}`, { replace: true });
    }
  }

  return (
    <button
      type="button"
      onClick={voltar}
      className="mb-4 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
    >
      <IconeVoltar />
      Voltar
    </button>
  );
}
