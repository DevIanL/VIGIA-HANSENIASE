/**
 * Nova entrada na recepção — a porta aberta do ambulatório.
 *
 * O fluxo espelha o balcão físico: primeiro se procura quem chegou, e só se não
 * houver cadastro é que se abre ficha nova. Essa ordem não é estética — é o que
 * mantém o Master Patient Index íntegro. Um contato já mapeado na árvore familiar
 * que adoece precisa continuar sendo a mesma pessoa, com o histórico junto.
 *
 * O desfecho `Descartado` **não apaga nada**: grava a triagem normalmente e deixa o
 * backend mover o status da pessoa. O registro segue contando como produtividade.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { ErroApi } from "../api/cliente";
import { criarPessoa, criarTriagem, listarUnidades } from "../api/recursos";
import { AreaTexto, Bloco, Campo, Marcacao, Selecao } from "../componentes/campos";
import { BuscaPessoa } from "../componentes/BuscaPessoa";
import { formatarData } from "../formato";
import {
  Cor,
  DesfechoTriagem,
  Escolaridade,
  EstadoCivil,
  OrigemEncaminhamento,
  RotuloCor,
  RotuloDesfechoTriagem,
  RotuloEscolaridade,
  RotuloEstadoCivil,
  RotuloOrigemEncaminhamento,
  RotuloSexo,
  RotuloStatusGeral,
  Sexo,
  StatusGeral,
  opcoes,
  type IErroValidacao,
  type IPessoa,
  type PayloadPessoa,
} from "../types";

/** Ficha em branco. Tipada como `PayloadPessoa` para o compilador cobrar campo novo. */
const PESSOA_EM_BRANCO: PayloadPessoa = {
  nome_completo: "",
  data_nascimento: "",
  cartao_sus: null,
  rg: "",
  telefone: "",
  sexo: Sexo.FEMININO,
  nome_mae: "",
  nome_pai: "",
  estado_civil: EstadoCivil.IGNORADO,
  cor: Cor.IGNORADA,
  escolaridade: Escolaridade.IGNORADO,
  endereco: "",
  bairro: "",
  municipio: "",
  ponto_referencia: "",
  // A triagem é quem decide o rumo; entra como suspeito e o desfecho ajusta.
  status_geral: StatusGeral.SUSPEITO,
  gestante: false,
  trimestre_gestacao: null,
  acs_referencia: "",
  unidade: "",
};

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

  const unidades = useQuery({ queryKey: ["unidades"], queryFn: listarUnidades });

  function alterarFicha<K extends keyof PayloadPessoa>(campo: K, valor: PayloadPessoa[K]) {
    setFicha((atual) => ({ ...atual, [campo]: valor }));
  }

  const salvar = useMutation({
    mutationFn: async () => {
      const pessoa = pessoaExistente ?? (await criarPessoa(ficha));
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
  const semUnidades = unidades.isSuccess && unidades.data.results.length === 0;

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
                  setCadastrandoNova(false);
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
                onClick={() => setPessoaExistente(null)}
                className="text-sm font-medium text-teal-800 underline"
              >
                Trocar
              </button>
            </div>
          )}
        </div>
      </Bloco>

      {/* --- Passo 2: ficha SINAN, só para cadastro novo --- */}
      {cadastrandoNova && pessoaExistente === null && (
        <>
          <Bloco titulo="2. Identificação (base SINAN)">
            <Campo
              id="nome_completo"
              rotulo="Nome completo"
              required
              larguraClasse="sm:col-span-4"
              value={ficha.nome_completo}
              erro={erros.nome_completo}
              onChange={(e) => alterarFicha("nome_completo", e.target.value)}
            />
            <Campo
              id="data_nascimento"
              rotulo="Data de nascimento"
              type="date"
              required
              larguraClasse="sm:col-span-2"
              value={ficha.data_nascimento}
              erro={erros.data_nascimento}
              onChange={(e) => alterarFicha("data_nascimento", e.target.value)}
            />
            <Selecao
              id="sexo"
              rotulo="Sexo"
              required
              larguraClasse="sm:col-span-2"
              value={ficha.sexo}
              erro={erros.sexo}
              onChange={(e) => alterarFicha("sexo", e.target.value as Sexo)}
            >
              {opcoes(RotuloSexo).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Campo
              id="cartao_sus"
              rotulo="Cartão SUS"
              inputMode="numeric"
              maxLength={15}
              larguraClasse="sm:col-span-2"
              dica="15 dígitos. Pode ficar em branco."
              value={ficha.cartao_sus ?? ""}
              erro={erros.cartao_sus}
              onChange={(e) =>
                alterarFicha("cartao_sus", e.target.value.trim() === "" ? null : e.target.value)
              }
            />
            <Campo
              id="rg"
              rotulo="RG"
              larguraClasse="sm:col-span-2"
              value={ficha.rg}
              erro={erros.rg}
              onChange={(e) => alterarFicha("rg", e.target.value)}
            />
            <Campo
              id="telefone"
              rotulo="Telefone"
              larguraClasse="sm:col-span-3"
              dica="Usado na busca ativa quando o retorno atrasa."
              value={ficha.telefone}
              erro={erros.telefone}
              onChange={(e) => alterarFicha("telefone", e.target.value)}
            />
            <Campo
              id="nome_mae"
              rotulo="Nome da mãe"
              larguraClasse="sm:col-span-3"
              value={ficha.nome_mae}
              erro={erros.nome_mae}
              onChange={(e) => alterarFicha("nome_mae", e.target.value)}
            />
            <Campo
              id="nome_pai"
              rotulo="Nome do pai"
              larguraClasse="sm:col-span-3"
              value={ficha.nome_pai}
              erro={erros.nome_pai}
              onChange={(e) => alterarFicha("nome_pai", e.target.value)}
            />
            <Selecao
              id="estado_civil"
              rotulo="Estado civil"
              larguraClasse="sm:col-span-2"
              value={ficha.estado_civil}
              erro={erros.estado_civil}
              onChange={(e) => alterarFicha("estado_civil", e.target.value as EstadoCivil)}
            >
              {opcoes(RotuloEstadoCivil).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Selecao
              id="cor"
              rotulo="Cor/raça (IBGE)"
              larguraClasse="sm:col-span-2"
              value={ficha.cor}
              erro={erros.cor}
              onChange={(e) => alterarFicha("cor", e.target.value as Cor)}
            >
              {opcoes(RotuloCor).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>
            <Selecao
              id="escolaridade"
              rotulo="Escolaridade"
              larguraClasse="sm:col-span-2"
              value={ficha.escolaridade}
              erro={erros.escolaridade}
              onChange={(e) => alterarFicha("escolaridade", e.target.value as Escolaridade)}
            >
              {opcoes(RotuloEscolaridade).map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.rotulo}
                </option>
              ))}
            </Selecao>

            {ficha.sexo === Sexo.FEMININO && (
              <>
                <div className="sm:col-span-3">
                  <Marcacao
                    id="gestante"
                    rotulo="Gestante"
                    checked={ficha.gestante}
                    onChange={(e) => {
                      alterarFicha("gestante", e.target.checked);
                      if (!e.target.checked) alterarFicha("trimestre_gestacao", null);
                    }}
                  />
                </div>
                {ficha.gestante && (
                  <Selecao
                    id="trimestre_gestacao"
                    rotulo="Trimestre"
                    larguraClasse="sm:col-span-3"
                    value={ficha.trimestre_gestacao ?? ""}
                    erro={erros.trimestre_gestacao}
                    onChange={(e) =>
                      alterarFicha(
                        "trimestre_gestacao",
                        e.target.value === "" ? null : (Number(e.target.value) as 1 | 2 | 3),
                      )
                    }
                  >
                    <option value="">—</option>
                    <option value="1">1º trimestre</option>
                    <option value="2">2º trimestre</option>
                    <option value="3">3º trimestre</option>
                  </Selecao>
                )}
              </>
            )}
          </Bloco>

          <Bloco
            titulo="3. Territorialização"
            descricao="A UBS e o ACS são por onde a busca ativa acontece quando o paciente falta."
          >
            <Campo
              id="endereco"
              rotulo="Endereço"
              larguraClasse="sm:col-span-4"
              value={ficha.endereco}
              erro={erros.endereco}
              onChange={(e) => alterarFicha("endereco", e.target.value)}
            />
            <Campo
              id="bairro"
              rotulo="Bairro"
              larguraClasse="sm:col-span-2"
              value={ficha.bairro}
              erro={erros.bairro}
              onChange={(e) => alterarFicha("bairro", e.target.value)}
            />
            <Campo
              id="municipio"
              rotulo="Município"
              larguraClasse="sm:col-span-3"
              value={ficha.municipio}
              erro={erros.municipio}
              onChange={(e) => alterarFicha("municipio", e.target.value)}
            />
            <Campo
              id="ponto_referencia"
              rotulo="Ponto de referência"
              larguraClasse="sm:col-span-3"
              value={ficha.ponto_referencia}
              erro={erros.ponto_referencia}
              onChange={(e) => alterarFicha("ponto_referencia", e.target.value)}
            />
            <Selecao
              id="unidade"
              rotulo="UBS de referência"
              required
              larguraClasse="sm:col-span-3"
              value={ficha.unidade}
              erro={erros.unidade}
              onChange={(e) => alterarFicha("unidade", e.target.value)}
            >
              <option value="">Selecione…</option>
              {unidades.data?.results.map((u) => (
                <option key={u.id_unidade} value={u.id_unidade}>
                  {u.nome_unidade} — {u.bairro}
                </option>
              ))}
            </Selecao>
            <Campo
              id="acs_referencia"
              rotulo="ACS de referência"
              larguraClasse="sm:col-span-3"
              dica="Agente comunitário da microárea."
              value={ficha.acs_referencia}
              erro={erros.acs_referencia}
              onChange={(e) => alterarFicha("acs_referencia", e.target.value)}
            />
            {semUnidades && (
              <p className="sm:col-span-6 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Nenhuma unidade de saúde cadastrada. Cadastre ao menos uma em{" "}
                <a href="/admin/vigilancia/unidadesaude/add/" className="underline">
                  /admin
                </a>{" "}
                antes de registrar entradas.
              </p>
            )}
          </Bloco>
        </>
      )}

      {/* --- Passo 3: a triagem em si --- */}
      {identificado && (
        <Bloco titulo={cadastrandoNova ? "4. Triagem" : "2. Triagem"}>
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
