/**
 * Aba de avaliação clínica: anamnese e body map.
 *
 * Uma pessoa acumula várias avaliações ao longo do tratamento, e cada uma carrega o
 * próprio mapa de lesões. Comparar dois mapas em datas diferentes é como a equipe
 * enxerga evolução ou piora — por isso a lesão pertence à avaliação, e não ao
 * paciente.
 *
 * As lesões são gravadas uma a uma, direto no endpoint `/api/lesoes/`. Salvar o
 * mapa inteiro de uma vez faria o profissional perder o trabalho se a consulta fosse
 * interrompida no meio, o que num ambulatório de porta aberta acontece o tempo todo.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import {
  atualizarAvaliacaoClinica,
  atualizarLesao,
  criarAvaliacaoClinica,
  criarLesao,
  listarAvaliacoesClinicas,
  listarLesoes,
  removerLesao,
} from "../../api/recursos";
import { BodyMap } from "../../componentes/BodyMap";
import { AreaTexto, Bloco, Campo, Marcacao, Selecao } from "../../componentes/campos";
import { EstadoVazio } from "../../componentes/EstadoVazio";
import { formatarData } from "../../formato";
import {
  CorLesao,
  RotuloCorLesao,
  RotuloSensibilidade,
  RotuloTipoLesao,
  Sensibilidade,
  TipoLesao,
  opcoes,
  type IAvaliacaoClinica,
  type ILesao,
  type IPessoa,
  type PayloadLesao,
} from "../../types";
import { usePacienteDoProntuario } from "../contextoProntuario";

interface IEditor {
  /** `null` enquanto a lesão ainda não foi gravada. */
  id: string | null;
  dados: PayloadLesao;
}

function lesaoEmBranco(avaliacao: string, x: number, y: number, regiao: string): PayloadLesao {
  return {
    coordenada_x: x,
    coordenada_y: y,
    regiao_anatomica: regiao,
    tipo_lesao: TipoLesao.MACULA,
    cor_lesao: "",
    prurido: false,
    perda_pelos: false,
    sensibilidade_termica: Sensibilidade.NAO_TESTADA,
    sensibilidade_dolorosa: Sensibilidade.NAO_TESTADA,
    sensibilidade_tatil: Sensibilidade.NAO_TESTADA,
    descricao_especifica: "",
    avaliacao_clinica: avaliacao,
  };
}

function EditorDeLesao({
  editor,
  aoAlterar,
  aoSalvar,
  aoRemover,
  aoCancelar,
  gravando,
}: {
  editor: IEditor;
  aoAlterar: <K extends keyof PayloadLesao>(campo: K, valor: PayloadLesao[K]) => void;
  aoSalvar: () => void;
  aoRemover: () => void;
  aoCancelar: () => void;
  gravando: boolean;
}) {
  const { id, dados } = editor;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        aoSalvar();
      }}
      className="space-y-4"
    >
      <Bloco
        titulo={id === null ? "Nova lesão" : "Editar lesão"}
        descricao={`${dados.regiao_anatomica} · posição ${(dados.coordenada_x * 100).toFixed(0)}%, ${(dados.coordenada_y * 100).toFixed(0)}%`}
      >
        <Selecao
          id="tipo_lesao"
          rotulo="Tipo"
          required
          larguraClasse="sm:col-span-3"
          value={dados.tipo_lesao}
          onChange={(e) => aoAlterar("tipo_lesao", e.target.value as TipoLesao)}
        >
          {opcoes(RotuloTipoLesao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>
        <Selecao
          id="cor_lesao"
          rotulo="Cor"
          larguraClasse="sm:col-span-3"
          value={dados.cor_lesao}
          onChange={(e) => aoAlterar("cor_lesao", e.target.value as CorLesao | "")}
        >
          <option value="">Não informada</option>
          {opcoes(RotuloCorLesao).map((o) => (
            <option key={o.valor} value={o.valor}>
              {o.rotulo}
            </option>
          ))}
        </Selecao>

        <Campo
          id="regiao_anatomica"
          rotulo="Região anatômica"
          required
          larguraClasse="sm:col-span-6"
          dica="Preenchida pela região clicada no mapa; ajuste se precisar detalhar."
          value={dados.regiao_anatomica}
          onChange={(e) => aoAlterar("regiao_anatomica", e.target.value)}
        />

        <div className="sm:col-span-3">
          <Marcacao
            id="prurido"
            rotulo="Prurido"
            checked={dados.prurido}
            onChange={(e) => aoAlterar("prurido", e.target.checked)}
          />
        </div>
        <div className="sm:col-span-3">
          <Marcacao
            id="perda_pelos"
            rotulo="Perda de pelos"
            checked={dados.perda_pelos}
            onChange={(e) => aoAlterar("perda_pelos", e.target.checked)}
          />
        </div>

        {(
          [
            ["sensibilidade_termica", "Sensibilidade térmica"],
            ["sensibilidade_dolorosa", "Sensibilidade dolorosa"],
            ["sensibilidade_tatil", "Sensibilidade tátil"],
          ] as const
        ).map(([campo, rotulo]) => (
          <Selecao
            key={campo}
            id={campo}
            rotulo={rotulo}
            larguraClasse="sm:col-span-2"
            value={dados[campo]}
            onChange={(e) => aoAlterar(campo, e.target.value as Sensibilidade)}
          >
            {opcoes(RotuloSensibilidade).map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.rotulo}
              </option>
            ))}
          </Selecao>
        ))}

        <AreaTexto
          id="descricao_especifica"
          rotulo="Descrição específica"
          larguraClasse="sm:col-span-6"
          rows={2}
          value={dados.descricao_especifica}
          onChange={(e) => aoAlterar("descricao_especifica", e.target.value)}
        />
      </Bloco>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="submit"
          disabled={gravando}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {gravando ? "Gravando…" : id === null ? "Adicionar lesão" : "Salvar lesão"}
        </button>
        <button
          type="button"
          onClick={aoCancelar}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Cancelar
        </button>
        {id !== null && (
          <button
            type="button"
            onClick={aoRemover}
            className="ml-auto rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50"
          >
            Remover lesão
          </button>
        )}
      </div>
    </form>
  );
}

function Anamnese({ avaliacao }: { avaliacao: IAvaliacaoClinica }) {
  const cliente = useQueryClient();
  const [motivo, setMotivo] = useState(avaliacao.motivo_investigacao_clinica);
  const [tempo, setTempo] = useState(
    avaliacao.tempo_doenca_meses === null ? "" : String(avaliacao.tempo_doenca_meses),
  );
  const [historia, setHistoria] = useState(avaliacao.historia_resumida);
  const [foco, setFoco] = useState(avaliacao.foco_suspeito);
  const [salvo, setSalvo] = useState(false);

  const salvar = useMutation({
    mutationFn: () =>
      atualizarAvaliacaoClinica(avaliacao.id_avaliacao_clinica, {
        motivo_investigacao_clinica: motivo,
        tempo_doenca_meses: tempo === "" ? null : Number(tempo),
        historia_resumida: historia,
        foco_suspeito: foco,
      }),
    onSuccess: async () => {
      setSalvo(true);
      await cliente.invalidateQueries({ queryKey: ["avaliacoes"] });
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setSalvo(false);
        salvar.mutate();
      }}
      className="space-y-4"
    >
      <Bloco titulo="Anamnese">
        <Campo
          id="motivo_investigacao_clinica"
          rotulo="Motivo da investigação"
          larguraClasse="sm:col-span-4"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />
        <Campo
          id="tempo_doenca_meses"
          rotulo="Tempo de doença (meses)"
          type="number"
          min={0}
          larguraClasse="sm:col-span-2"
          dica="Em branco se o paciente não souber precisar."
          value={tempo}
          onChange={(e) => setTempo(e.target.value)}
        />
        <AreaTexto
          id="historia_resumida"
          rotulo="História resumida"
          larguraClasse="sm:col-span-6"
          value={historia}
          onChange={(e) => setHistoria(e.target.value)}
        />
        <AreaTexto
          id="foco_suspeito"
          rotulo="Foco suspeito"
          larguraClasse="sm:col-span-6"
          rows={2}
          value={foco}
          onChange={(e) => setFoco(e.target.value)}
        />
      </Bloco>
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={salvar.isPending}
          className="rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {salvar.isPending ? "Gravando…" : "Salvar anamnese"}
        </button>
        {salvo && <span className="text-sm text-teal-700">Anamnese gravada.</span>}
      </div>
    </form>
  );
}

function PainelAvaliacao({ avaliacao }: { avaliacao: IAvaliacaoClinica }) {
  const cliente = useQueryClient();
  const [editor, setEditor] = useState<IEditor | null>(null);

  const lesoes = useQuery({
    queryKey: ["lesoes", avaliacao.id_avaliacao_clinica],
    queryFn: () => listarLesoes(avaliacao.id_avaliacao_clinica),
  });

  const lista = lesoes.data?.results ?? [];

  async function recarregar() {
    setEditor(null);
    await cliente.invalidateQueries();
  }

  const gravar = useMutation({
    mutationFn: () => {
      if (editor === null) throw new Error("nada em edição");
      return editor.id === null
        ? criarLesao(editor.dados)
        : atualizarLesao(editor.id, editor.dados);
    },
    onSuccess: recarregar,
  });

  const excluir = useMutation({
    mutationFn: () => {
      if (editor?.id == null) throw new Error("nada selecionado");
      return removerLesao(editor.id);
    },
    onSuccess: recarregar,
  });

  function alterar<K extends keyof PayloadLesao>(campo: K, valor: PayloadLesao[K]) {
    setEditor((atual) =>
      atual === null ? null : { ...atual, dados: { ...atual.dados, [campo]: valor } },
    );
  }

  function selecionar(id: string) {
    const lesao = lista.find((l) => l.id_lesao === id);
    if (lesao === undefined) return;
    // Campo a campo, e nao por espalhamento: assim o compilador cobra a atualizacao
    // aqui se uma coluna nova aparecer no serializer.
    setEditor({
      id,
      dados: {
        coordenada_x: lesao.coordenada_x,
        coordenada_y: lesao.coordenada_y,
        regiao_anatomica: lesao.regiao_anatomica,
        tipo_lesao: lesao.tipo_lesao,
        cor_lesao: lesao.cor_lesao,
        prurido: lesao.prurido,
        perda_pelos: lesao.perda_pelos,
        sensibilidade_termica: lesao.sensibilidade_termica,
        sensibilidade_dolorosa: lesao.sensibilidade_dolorosa,
        sensibilidade_tatil: lesao.sensibilidade_tatil,
        descricao_especifica: lesao.descricao_especifica,
        avaliacao_clinica: lesao.avaliacao_clinica,
      },
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4">
        <BodyMap
          lesoes={lista}
          selecionada={editor?.id ?? null}
          aoMarcar={({ x, y, regiao }) =>
            setEditor({
              id: null,
              dados: lesaoEmBranco(avaliacao.id_avaliacao_clinica, x, y, regiao),
            })
          }
          aoSelecionar={selecionar}
          pendente={
            editor?.id === null
              ? {
                  x: editor.dados.coordenada_x,
                  y: editor.dados.coordenada_y,
                  regiao: editor.dados.regiao_anatomica,
                }
              : null
          }
          regiaoAtiva={editor?.dados.regiao_anatomica ?? null}
        />
        <p className="text-sm text-slate-500">
          Clique sobre o corpo para marcar uma lesão, ou sobre uma marca existente para
          editá-la. As duas vistas fazem parte do mesmo mapa.
        </p>

        {lista.length > 0 && (
          <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white text-sm">
            {lista.map((lesao: ILesao, i: number) => (
              <li key={lesao.id_lesao}>
                <button
                  type="button"
                  onClick={() => selecionar(lesao.id_lesao)}
                  className={`flex w-full items-baseline gap-2 px-4 py-2 text-left transition hover:bg-teal-50 ${
                    editor?.id === lesao.id_lesao ? "bg-teal-50" : ""
                  }`}
                >
                  <span className="font-semibold tabular-nums text-slate-500">{i + 1}.</span>
                  <span>
                    <span className="font-medium">{RotuloTipoLesao[lesao.tipo_lesao]}</span>{" "}
                    em {lesao.regiao_anatomica}
                    <span className="block text-xs text-slate-500">
                      térmica {RotuloSensibilidade[lesao.sensibilidade_termica].toLowerCase()} ·
                      dolorosa {RotuloSensibilidade[lesao.sensibilidade_dolorosa].toLowerCase()} ·
                      tátil {RotuloSensibilidade[lesao.sensibilidade_tatil].toLowerCase()}
                      {lesao.prurido && " · prurido"}
                      {lesao.perda_pelos && " · perda de pelos"}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* O editor vem antes da anamnese: fica ao lado do mapa, onde o olho já está. */}
      <div className="space-y-6">
        {editor !== null ? (
          <EditorDeLesao
            editor={editor}
            aoAlterar={alterar}
            aoSalvar={() => gravar.mutate()}
            aoRemover={() => excluir.mutate()}
            aoCancelar={() => setEditor(null)}
            gravando={gravar.isPending || excluir.isPending}
          />
        ) : (
          <p className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
            Nenhuma lesão selecionada. Clique no mapa ao lado para começar.
          </p>
        )}
        <Anamnese key={avaliacao.id_avaliacao_clinica} avaliacao={avaliacao} />
      </div>
    </div>
  );
}

export function AbaAvaliacaoClinica() {
  const paciente: IPessoa = usePacienteDoProntuario();
  const cliente = useQueryClient();
  const [escolhida, setEscolhida] = useState<string | null>(null);

  const avaliacoes = useQuery({
    queryKey: ["avaliacoes", paciente.id_pessoa],
    queryFn: () => listarAvaliacoesClinicas(paciente.id_pessoa),
  });

  const criar = useMutation({
    mutationFn: () =>
      criarAvaliacaoClinica({
        pessoa: paciente.id_pessoa,
        data_hora_avaliacao_clinica: new Date().toISOString(),
        motivo_investigacao_clinica: "",
        tempo_doenca_meses: null,
        historia_resumida: "",
        foco_suspeito: "",
      }),
    onSuccess: async (nova) => {
      setEscolhida(nova.id_avaliacao_clinica);
      await cliente.invalidateQueries({ queryKey: ["avaliacoes"] });
    },
  });

  if (avaliacoes.isPending) return <p className="text-slate-500">Carregando avaliações…</p>;
  if (avaliacoes.isError) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-red-800">
        {avaliacoes.error.message}
      </p>
    );
  }

  const lista = avaliacoes.data.results;
  // Sem efeito nem estado espelhado: a seleção padrão é a avaliação mais recente.
  const atual = lista.find((a) => a.id_avaliacao_clinica === escolhida) ?? lista[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        {lista.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {lista.map((a) => (
              <button
                key={a.id_avaliacao_clinica}
                type="button"
                onClick={() => setEscolhida(a.id_avaliacao_clinica)}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium transition ${
                  a.id_avaliacao_clinica === atual.id_avaliacao_clinica
                    ? "border-teal-700 bg-teal-50 text-teal-800"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {formatarData(a.data_hora_avaliacao_clinica.slice(0, 10))}
                <span className="ml-1.5 text-xs text-slate-500">
                  ({a.lesoes.length} {a.lesoes.length === 1 ? "lesão" : "lesões"})
                </span>
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => criar.mutate()}
          disabled={criar.isPending}
          className="ml-auto rounded-md bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-800 disabled:opacity-50"
        >
          {criar.isPending ? "Criando…" : "Nova avaliação"}
        </button>
      </div>

      {atual === undefined ? (
        <EstadoVazio>
          Nenhuma avaliação clínica registrada para {paciente.nome_completo}.
          <br />
          Clique em <strong>Nova avaliação</strong> para abrir o body map.
        </EstadoVazio>
      ) : (
        <PainelAvaliacao key={atual.id_avaliacao_clinica} avaliacao={atual} />
      )}
    </div>
  );
}
