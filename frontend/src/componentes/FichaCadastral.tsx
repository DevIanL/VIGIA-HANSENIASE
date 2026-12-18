/**
 * Blocos de Identificação e Territorialização do cadastro da pessoa (base SINAN).
 *
 * Compartilhados pela Nova entrada e pela Editar entrada: a recepção corrige o
 * cadastro com os mesmos campos com que o criou. Mantidos em um só lugar para que
 * um campo novo não apareça numa tela e falte na outra.
 */

import { useQuery } from "@tanstack/react-query";

import { listarUnidades } from "../api/recursos";
import { digitosDigitados, formatarCartaoSus, formatarCpf, formatarTelefone } from "../formato";
import { AreaTexto, Bloco, Campo, Marcacao, Selecao } from "./campos";
import {
  Cor,
  Escolaridade,
  EstadoCivil,
  RotuloCor,
  RotuloEscolaridade,
  RotuloEstadoCivil,
  RotuloSexo,
  Sexo,
  opcoes,
  type IErroValidacao,
  type PayloadPessoa,
} from "../types";

const HISTORICO = [
  {
    campo: "alergias_medicamentosas",
    descricao: "descricao_alergias_medicamentosas",
    rotulo: "Alergias medicamentosas",
  },
  {
    campo: "comorbidades",
    descricao: "descricao_comorbidades",
    rotulo: "Comorbidades",
  },
  {
    campo: "medicamentos_em_uso",
    descricao: "descricao_medicamentos_em_uso",
    rotulo: "Medicamentos em uso",
  },
] as const;

export function FichaCadastral({
  ficha,
  alterar,
  erros,
  numeroInicial,
}: {
  ficha: PayloadPessoa;
  alterar: <K extends keyof PayloadPessoa>(campo: K, valor: PayloadPessoa[K]) => void;
  erros: IErroValidacao;
  /** Número do primeiro bloco, para encaixar na sequência da tela que o usa. */
  numeroInicial: number;
}) {
  const unidades = useQuery({
    queryKey: ["unidades"],
    queryFn: listarUnidades,
  });
  const semUnidades = unidades.isSuccess && unidades.data.results.length === 0;

  return (
    <>
      <Bloco titulo={`${numeroInicial}. Identificação (base SINAN)`}>
        <Campo
          id="nome_completo"
          rotulo="Nome completo"
          required
          larguraClasse="sm:col-span-4"
          value={ficha.nome_completo}
          erro={erros.nome_completo}
          onChange={(e) => alterar("nome_completo", e.target.value)}
        />
        <Campo
          id="data_nascimento"
          rotulo="Data de nascimento"
          type="date"
          required
          larguraClasse="sm:col-span-2"
          value={ficha.data_nascimento}
          erro={erros.data_nascimento}
          onChange={(e) => alterar("data_nascimento", e.target.value)}
        />
        <Selecao
          id="sexo"
          rotulo="Sexo"
          required
          larguraClasse="sm:col-span-2"
          value={ficha.sexo}
          erro={erros.sexo}
          onChange={(e) => alterar("sexo", e.target.value as Sexo)}
        >
          {opcoes(RotuloSexo).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Campo
          id="cpf"
          rotulo="CPF"
          required
          inputMode="numeric"
          autoComplete="off"
          larguraClasse="sm:col-span-2"
          dica="11 dígitos. Um CPF por pessoa."
          value={formatarCpf(ficha.cpf)}
          erro={erros.cpf}
          onChange={(e) => alterar("cpf", digitosDigitados(e.target.value, 11) || null)}
        />
        <Campo
          id="cartao_sus"
          rotulo="Cartão SUS"
          inputMode="numeric"
          autoComplete="off"
          larguraClasse="sm:col-span-2"
          dica="15 dígitos. Pode ficar em branco."
          value={formatarCartaoSus(ficha.cartao_sus)}
          erro={erros.cartao_sus}
          onChange={(e) => alterar("cartao_sus", digitosDigitados(e.target.value, 15) || null)}
        />
        <Campo
          id="rg"
          rotulo="RG"
          larguraClasse="sm:col-span-2"
          value={ficha.rg}
          erro={erros.rg}
          onChange={(e) => alterar("rg", e.target.value)}
        />
        <Campo
          id="telefone"
          rotulo="Telefone"
          larguraClasse="sm:col-span-4"
          type="tel"
          inputMode="numeric"
          placeholder="(85) 99999-8888"
          dica="Com DDD. Usado na busca ativa quando o retorno atrasa."
          value={formatarTelefone(ficha.telefone)}
          erro={erros.telefone}
          onChange={(e) => alterar("telefone", digitosDigitados(e.target.value, 11))}
        />
        <Campo
          id="nome_mae"
          rotulo="Nome da mãe"
          larguraClasse="sm:col-span-3"
          value={ficha.nome_mae}
          erro={erros.nome_mae}
          onChange={(e) => alterar("nome_mae", e.target.value)}
        />
        <Campo
          id="nome_pai"
          rotulo="Nome do pai"
          larguraClasse="sm:col-span-3"
          value={ficha.nome_pai}
          erro={erros.nome_pai}
          onChange={(e) => alterar("nome_pai", e.target.value)}
        />
        <Selecao
          id="estado_civil"
          rotulo="Estado civil"
          larguraClasse="sm:col-span-2"
          value={ficha.estado_civil}
          erro={erros.estado_civil}
          onChange={(e) => alterar("estado_civil", e.target.value as EstadoCivil)}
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
          onChange={(e) => alterar("cor", e.target.value as Cor)}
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
          onChange={(e) => alterar("escolaridade", e.target.value as Escolaridade)}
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
                  alterar("gestante", e.target.checked);
                  if (!e.target.checked) alterar("trimestre_gestacao", null);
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
                  alterar(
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
        titulo={`${numeroInicial + 1}. Territorialização`}
        descricao="A UBS e o ACS são por onde a busca ativa acontece quando o paciente falta."
      >
        <Campo
          id="endereco"
          rotulo="Endereço"
          larguraClasse="sm:col-span-4"
          value={ficha.endereco}
          erro={erros.endereco}
          onChange={(e) => alterar("endereco", e.target.value)}
        />
        <Campo
          id="bairro"
          rotulo="Bairro"
          larguraClasse="sm:col-span-2"
          value={ficha.bairro}
          erro={erros.bairro}
          onChange={(e) => alterar("bairro", e.target.value)}
        />
        <Campo
          id="municipio"
          rotulo="Município"
          larguraClasse="sm:col-span-3"
          value={ficha.municipio}
          erro={erros.municipio}
          onChange={(e) => alterar("municipio", e.target.value)}
        />
        <Campo
          id="ponto_referencia"
          rotulo="Ponto de referência"
          larguraClasse="sm:col-span-3"
          value={ficha.ponto_referencia}
          erro={erros.ponto_referencia}
          onChange={(e) => alterar("ponto_referencia", e.target.value)}
        />
        <Selecao
          id="unidade"
          rotulo="UBS de referência"
          required
          larguraClasse="sm:col-span-3"
          value={ficha.unidade}
          erro={erros.unidade}
          onChange={(e) => alterar("unidade", e.target.value)}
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
          onChange={(e) => alterar("acs_referencia", e.target.value)}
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
      <Bloco titulo="Histórico de saúde">
        {HISTORICO.map(({ campo, descricao, rotulo }) => (
          <div key={campo} className="space-y-2 sm:col-span-2">
            <Selecao
              id={campo}
              rotulo={rotulo}
              value={ficha[campo] === null ? "" : String(ficha[campo])}
              erro={erros[campo]}
              onChange={(e) => {
                const valor = e.target.value === "" ? null : e.target.value === "true";
                alterar(campo, valor);
                if (valor !== true) alterar(descricao, "");
              }}
            >
              <option value="">Não informado</option>
              <option value="true">Sim</option>
              <option value="false">Não</option>
            </Selecao>
            {ficha[campo] === true && (
              <AreaTexto
                id={descricao}
                rotulo={`Quais? (${rotulo})`}
                required
                value={ficha[descricao]}
                erro={erros[descricao]}
                onChange={(e) => alterar(descricao, e.target.value)}
              />
            )}
          </div>
        ))}
      </Bloco>
    </>
  );
}
