/**
 * Nova entrada na recepção — a porta aberta do ambulatório.
 *
 * O fluxo espelha o balcão físico: primeiro se procura quem chegou, e só se não
 * houver cadastro é que se abre ficha nova. Essa ordem não é estética — é o que
 * mantém o Master Patient Index íntegro. Um contato já mapeado na árvore familiar
 * que adoece precisa continuar sendo a mesma pessoa, com o histórico junto.
 *
 * Quem já tem cadastro chega com a ficha aberta e preenchida: a recepção confere e
 * corrige telefone e endereço na própria entrada — são eles que sustentam a busca
 * ativa quando o retorno atrasa.
 *
 * O desfecho `Descartado` **não apaga nada**: grava a triagem normalmente e deixa o
 * backend mover o status da pessoa. O registro segue contando como produtividade.
 */

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { ErroApi } from "../api/cliente";
import { atualizarPessoa, criarPessoa, criarTriagem } from "../api/recursos";
import { AreaTexto, Bloco, Selecao } from "../componentes/campos";
import { BuscaPessoa } from "../componentes/BuscaPessoa";
import { PESSOA_EM_BRANCO, fichaDaPessoa, semSituacao } from "../cadastroPessoa";
import { FichaCadastral } from "../componentes/FichaCadastral";
import { formatarData } from "../formato";
import {
  DesfechoTriagem,
  OrigemEncaminhamento,
  RotuloDesfechoTriagem,
  RotuloOrigemEncaminhamento,
  RotuloStatusGeral,
  opcoes,
  type IErroValidacao,
  type IPessoa,
  type PayloadPessoa,
} from "../types";

export function TriagemNova() {
  const navegar = useNavigate();
  const cliente = useQueryClient();

  const [pessoaExistente, setPessoaExistente] = useState<IPessoa | null>(null);
  const [cadastrandoNova, setCadastrandoNova] = useState(false);
  const [ficha, setFicha] = useState<PayloadPessoa>(PESSOA_EM_BRANCO);
  const [origem, setOrigem] = useState<OrigemEncaminhamento>(
    OrigemEncaminhamento.DEMANDA_ESPONTANEA,
  );
  const [desfecho, setDesfecho] = useState<DesfechoTriagem>(
    DesfechoTriagem.ENCAMINHADO_CONSULTA,
  );
  const [observacoes, setObservacoes] = useState("");
  const [erros, setErros] = useState<IErroValidacao>({});
  const [falhaGeral, setFalhaGeral] = useState<string | null>(null);

  function alterarFicha<K extends keyof PayloadPessoa>(campo: K, valor: PayloadPessoa[K]) {
    setFicha((atual) => ({ ...atual, [campo]: valor }));
  }

  const salvar = useMutation({
    mutationFn: async () => {
      // O cadastro vai antes da triagem: um erro de campo na ficha para tudo
      // antes de a entrada ser gravada.
      const pessoa = pessoaExistente
        ? await atualizarPessoa(pessoaExistente.id_pessoa, semSituacao(ficha))
        : await criarPessoa(ficha);
      return criarTriagem({
        pessoa: pessoa.id_pessoa,
        data_hora_atendimento: new Date().toISOString(),
        origem_encaminhamento: origem,
        desfecho,
        observacoes_iniciais: observacoes,
      });
    },
    onSuccess: async () => {
      await cliente.invalidateQueries();
      navegar("/recepcao");
    },
    onError: (falha) => {
      if (falha instanceof ErroApi && falha.errosDeCampo !== null) {
        setErros(falha.errosDeCampo);
        setFalhaGeral(null);
      } else {
        setErros({});
        setFalhaGeral(
          falha instanceof Error ? falha.message : "Não foi possível gravar a entrada.",
        );
      }
    },
  });

  const identificado = pessoaExistente !== null || cadastrandoNova;

  function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    setErros({});
    setFalhaGeral(null);
    salvar.mutate();
  }

  return (
    <form onSubmit={enviar} className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nova entrada</h1>
        <p className="text-sm text-slate-500">
          Acolhimento e triagem — registre a chegada e o encaminhamento.
        </p>
      </div>

      {/* --- Passo 1: quem chegou --- */}
      <Bloco
        titulo="1. Quem está chegando"
        descricao="Procure antes de cadastrar: reaproveitar a ficha preserva o histórico da pessoa."
      >
        <div className="sm:col-span-6">
          {pessoaExistente === null ? (
            <div className="space-y-3">
              <BuscaPessoa
                aoSelecionar={(p) => {
                  setPessoaExistente(p);
                  setFicha(fichaDaPessoa(p));
                  setCadastrandoNova(false);
                  setErros({});
                }}
              />
              {!cadastrandoNova && (
                <button
                  type="button"
                  onClick={() => setCadastrandoNova(true)}
                  className="rounded-md border border-teal-600 px-3 py-1.5 text-sm font-medium text-teal-700 transition hover:bg-teal-50"
                >
                  Não encontrei — cadastrar nova pessoa
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-teal-200 bg-teal-50 px-4 py-3">
              <div>
                <div className="font-medium">{pessoaExistente.nome_completo}</div>
                <div className="text-xs text-slate-600">
                  {formatarData(pessoaExistente.data_nascimento)} · {pessoaExistente.idade}{" "}
                  anos · {RotuloStatusGeral[pessoaExistente.status_geral]} ·{" "}
                  {pessoaExistente.unidade_nome}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPessoaExistente(null);
                  setFicha(PESSOA_EM_BRANCO);
                  setErros({});
                }}
                className="text-sm font-medium text-teal-800 underline"
              >
                Trocar
              </button>
            </div>
          )}
        </div>
      </Bloco>

      {/* --- Passos 2 e 3: ficha SINAN — nova, ou a existente para conferir --- */}
      {identificado && (
        <FichaCadastral
          ficha={ficha}
          alterar={alterarFicha}
          erros={erros}
          numeroInicial={2}
        />
      )}

      {/* --- Passo 4: a triagem em si --- */}
      {identificado && (
        <Bloco titulo="4. Triagem">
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
              O caso será marcado como <strong>descartado</strong>: sai da lista de
              pacientes ativos, mas <strong>permanece no banco</strong> contando como
              produtividade do serviço.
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
          disabled={!identificado || salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending ? "Gravando…" : "Registrar entrada"}
        </button>
        <button
          type="button"
          onClick={() => navegar("/recepcao")}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
