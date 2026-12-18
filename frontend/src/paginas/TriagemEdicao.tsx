/**
 * Correção de uma entrada já registrada.
 *
 * Edita o cadastro da pessoa (identificação e territorialização) e os campos da
 * triagem. Trocar o desfecho reaplica a regra no backend: um caso descartado por
 * engano volta a ser suspeito, e vice-versa. A situação da pessoa nunca é enviada —
 * ela é derivada pelo backend.
 *
 * O formulário é um componente à parte que só monta depois de a triagem e a pessoa
 * chegarem, e inicializa o estado direto dos dados. Espelhar o servidor no estado
 * local com um `useEffect` renderizaria uma vez com o formulário vazio e criaria uma
 * janela em que o profissional poderia digitar sobre valores prestes a ser sobrescritos.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { ErroApi } from "../api/cliente";
import {
  atualizarPessoa,
  atualizarTriagem,
  listarTriagens,
  obterPessoa,
  obterTriagem,
} from "../api/recursos";
import { AreaTexto, Bloco, Selecao } from "../componentes/campos";
import { fichaDaPessoa, semSituacao } from "../cadastroPessoa";
import { FichaCadastral } from "../componentes/FichaCadastral";
import { formatarData } from "../formato";
import {
  DesfechoTriagem,
  OrigemEncaminhamento,
  RotuloDesfechoTriagem,
  RotuloOrigemEncaminhamento,
  opcoes,
  type IErroValidacao,
  type IPessoa,
  type ITriagem,
  type PayloadPessoa,
} from "../types";

function Formulario({
  triagem,
  pessoa,
  destino,
}: {
  triagem?: ITriagem;
  pessoa: IPessoa;
  destino: string;
}) {
  const navegar = useNavigate();
  const cliente = useQueryClient();

  const [ficha, setFicha] = useState<PayloadPessoa>(() => fichaDaPessoa(pessoa));
  const [origem, setOrigem] = useState<OrigemEncaminhamento>(
    triagem?.origem_encaminhamento ?? OrigemEncaminhamento.DEMANDA_ESPONTANEA,
  );
  const [desfecho, setDesfecho] = useState<DesfechoTriagem>(
    triagem?.desfecho ?? DesfechoTriagem.ENCAMINHADO_CONSULTA,
  );
  const [observacoes, setObservacoes] = useState(triagem?.observacoes_iniciais ?? "");
  const [erros, setErros] = useState<IErroValidacao>({});
  const [falhaGeral, setFalhaGeral] = useState<string | null>(null);

  function alterarFicha<K extends keyof PayloadPessoa>(campo: K, valor: PayloadPessoa[K]) {
    setFicha((atual) => ({ ...atual, [campo]: valor }));
  }

  const salvar = useMutation({
    mutationFn: async () => {
      await atualizarPessoa(pessoa.id_pessoa, semSituacao(ficha));
      if (triagem)
        await atualizarTriagem(triagem.id_triagem, {
          origem_encaminhamento: origem,
          desfecho,
          observacoes_iniciais: observacoes,
        });
    },
    onSuccess: async () => {
      await cliente.invalidateQueries();
      navegar(destino);
    },
    onError: (falha) => {
      if (falha instanceof ErroApi && falha.errosDeCampo !== null) {
        setErros(falha.errosDeCampo);
        setFalhaGeral(null);
      } else {
        setErros({});
        setFalhaGeral(
          falha instanceof Error ? falha.message : "Não foi possível gravar as alterações.",
        );
      }
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErros({});
        setFalhaGeral(null);
        salvar.mutate();
      }}
      className="space-y-5"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Editar cadastro</h1>
        <p className="text-sm text-slate-500">
          {pessoa.nome_completo}
          {triagem && ` · ${formatarData(triagem.data_hora_atendimento.slice(0, 10))}`}
        </p>
      </div>

      <FichaCadastral ficha={ficha} alterar={alterarFicha} erros={erros} numeroInicial={1} />

      {triagem && (
        <Bloco titulo="3. Dados da triagem">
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
            rotulo="Observações"
            larguraClasse="sm:col-span-6"
            value={observacoes}
            erro={erros.observacoes_iniciais}
            onChange={(e) => setObservacoes(e.target.value)}
          />
          {desfecho === DesfechoTriagem.DESCARTADO && (
            <p className="sm:col-span-6 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
              Descartado sai da lista de pacientes ativos, mas <strong>permanece no banco</strong>{" "}
              contando como produtividade.
            </p>
          )}
        </Bloco>
      )}

      {falhaGeral !== null && (
        <p role="alert" className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-800">
          {falhaGeral}
        </p>
      )}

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
          onClick={() => navegar(destino)}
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
  const idPessoa = triagem.data?.pessoa ?? "";
  const pessoa = useQuery({
    queryKey: ["pessoa", idPessoa],
    queryFn: () => obterPessoa(idPessoa),
    enabled: idPessoa !== "",
  });

  const falha = triagem.error ?? pessoa.error;
  if (falha) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {falha.message}
      </p>
    );
  }
  if (!triagem.isSuccess || !pessoa.isSuccess) {
    return <p className="text-slate-500">Carregando…</p>;
  }

  return (
    <Formulario
      key={`${triagem.data.id_triagem}:${pessoa.data.id_pessoa}`}
      triagem={triagem.data}
      pessoa={pessoa.data}
      destino="/recepcao"
    />
  );
}

export function PessoaEdicao() {
  const { id = "" } = useParams();
  const pessoa = useQuery({
    queryKey: ["pessoa", id],
    queryFn: () => obterPessoa(id),
  });
  const triagens = useQuery({
    queryKey: ["triagens", id],
    queryFn: () => listarTriagens({ pessoa: id, ordering: "-data_hora_atendimento" }),
  });
  const falha = pessoa.error ?? triagens.error;
  if (falha)
    return (
      <p role="alert" className="text-red-800">
        {falha.message}
      </p>
    );
  if (!pessoa.isSuccess || !triagens.isSuccess) return <p>Carregando…</p>;
  return (
    <Formulario
      key={id}
      pessoa={pessoa.data}
      triagem={triagens.data.results[0]}
      destino={`/pacientes/${id}`}
    />
  );
}
