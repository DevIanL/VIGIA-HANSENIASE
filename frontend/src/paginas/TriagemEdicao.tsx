/**
 * Correção de uma entrada já registrada.
 *
 * Só os campos da triagem são editáveis aqui — os dados da pessoa pertencem ao
 * cadastro, não ao atendimento do dia. Trocar o desfecho reaplica a regra no
 * backend: um caso descartado por engano volta a ser suspeito, e vice-versa.
 *
 * O formulário é um componente à parte que só monta depois de a triagem chegar, e
 * inicializa o estado direto dos dados. Espelhar o servidor no estado local com um
 * `useEffect` renderizaria uma vez com o formulário vazio e criaria uma janela em
 * que o profissional poderia digitar sobre valores prestes a ser sobrescritos.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ErroApi } from "../api/cliente";
import { atualizarTriagem, obterTriagem } from "../api/recursos";
import { AreaTexto, Bloco, Selecao } from "../componentes/campos";
import { formatarData } from "../formato";
import {
  DesfechoTriagem,
  OrigemEncaminhamento,
  RotuloDesfechoTriagem,
  RotuloOrigemEncaminhamento,
  opcoes,
  type IErroValidacao,
  type ITriagem,
} from "../types";

function Formulario({ triagem }: { triagem: ITriagem }) {
  const navegar = useNavigate();
  const cliente = useQueryClient();

  const [origem, setOrigem] = useState<OrigemEncaminhamento>(triagem.origem_encaminhamento);
  const [desfecho, setDesfecho] = useState<DesfechoTriagem>(triagem.desfecho);
  const [observacoes, setObservacoes] = useState(triagem.observacoes_iniciais);
  const [erros, setErros] = useState<IErroValidacao>({});

  const salvar = useMutation({
    mutationFn: () =>
      atualizarTriagem(triagem.id_triagem, {
        origem_encaminhamento: origem,
        desfecho,
        observacoes_iniciais: observacoes,
      }),
    onSuccess: async () => {
      await cliente.invalidateQueries();
      navegar("/recepcao");
    },
    onError: (falha) => {
      setErros(falha instanceof ErroApi ? (falha.errosDeCampo ?? {}) : {});
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Editar entrada</h1>
        <p className="text-sm text-slate-500">
          {triagem.pessoa_nome} · {formatarData(triagem.data_hora_atendimento.slice(0, 10))}
        </p>
      </div>

      <Bloco titulo="Dados da triagem">
        <Selecao
          id="origem_encaminhamento"
          rotulo="Origem do encaminhamento"
          required
          larguraClasse="sm:col-span-3"
          value={origem}
          erro={erros.origem_encaminhamento}
          onChange={(e) => setOrigem(e.target.value as OrigemEncaminhamento)}
        >
          {opcoes(RotuloOrigemEncaminhamento).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="desfecho"
          rotulo="Desfecho"
          required
          larguraClasse="sm:col-span-3"
          value={desfecho}
          erro={erros.desfecho}
          onChange={(e) => setDesfecho(e.target.value as DesfechoTriagem)}
        >
          {opcoes(RotuloDesfechoTriagem).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <AreaTexto
          id="observacoes_iniciais"
          rotulo="Observações da recepção"
          larguraClasse="sm:col-span-6"
          value={observacoes}
          erro={erros.observacoes_iniciais}
          onChange={(e) => setObservacoes(e.target.value)}
        />
        {desfecho === DesfechoTriagem.DESCARTADO && (
          <p className="sm:col-span-6 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
            Descartado sai da lista de pacientes ativos, mas{" "}
            <strong>permanece no banco</strong> contando como produtividade.
          </p>
        )}
      </Bloco>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending ? "Gravando…" : "Salvar alterações"}
        </button>
        <button
          type="button"
          onClick={() => navegar("/recepcao")}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Voltar
        </button>
      </div>
    </form>
  );
}

export function TriagemEdicao() {
  const { id = "" } = useParams();
  const triagem = useQuery({
    queryKey: ["triagem", id],
    queryFn: () => obterTriagem(id),
    enabled: id !== "",
  });

  if (triagem.isPending) return <p className="text-slate-500">Carregando…</p>;
  if (triagem.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {triagem.error.message}
      </p>
    );
  }

  return <Formulario key={triagem.data.id_triagem} triagem={triagem.data} />;
}
