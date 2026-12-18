import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { obterProntuario } from "../api/recursos";
import { formatarData, formatarCpf, formatarTelefone } from "../formato";
import * as D from "../types/dominios";

const SECOES = [
  ["triagens", "Cadastro e triagens"],
  ["avaliacoes_clinicas", "Avaliações clínicas"],
  ["avaliacoes_neurologicas", "Avaliações neurológicas (ANS)"],
  ["exames_laboratoriais", "Exames laboratoriais"],
  ["diagnosticos", "Diagnósticos (SINAN)"],
  ["doses_pqt", "Doses de PQT"],
  ["reacoes", "Reações hansênicas"],
  ["dispensacoes_reacoes", "Dispensações de medicamentos para reações"],
  ["validacoes_planejamento", "Planejamento familiar"],
  ["contatos", "Contatos vinculados"],
  ["monitoramentos", "Monitoramento de contato"],
  ["acompanhamentos_pos_alta", "Acompanhamento pós-alta"],
  ["atendimentos_multidisciplinares", "Atendimentos multidisciplinares"],
] as const;

const ROTULOS: Record<string, string> = {
  cpf: "CPF",
  rg: "RG",
  cartao_sus: "Cartão SUS",
  acs_referencia: "ACS de referência",
  unidade_nome: "Unidade de saúde",
  nome_mae: "Nome da mãe",
  nome_pai: "Nome do pai",
  endereco: "Endereço",
  municipio: "Município",
  data_nascimento: "Data de nascimento",
  numero_sinan: "Número SINAN",
  status_geral: "Situação",
  observacoes: "Observações",
  reacoes: "Reações",
  descricao_alergias_medicamentosas: "Alergias informadas",
  descricao_comorbidades: "Comorbidades informadas",
  descricao_medicamentos_em_uso: "Medicamentos informados",
  baciloscopia_diagnostico: "Índice baciloscópico no diagnóstico",
  baciloscopia_alta: "Índice baciloscópico na alta",
  proxima_baciloscopia: "Próxima baciloscopia",
  conduta_outra: "Outra conduta",
  medicacao_outra: "Outra medicação",
  mapa_rosto_olhos: "Face e olhos",
  mapa_palpacao_nervos: "Palpação dos nervos",
  mapa_forca_motora: "Força motora",
  mapa_sensibilidade_monofilamentos: "Sensibilidade e monofilamentos",
};
const DOMINIOS: Record<string, Record<string, string>> = {
  sexo: D.RotuloSexo,
  status_geral: D.RotuloStatusGeral,
  contato_status: D.RotuloStatusGeral,
  cor: D.RotuloCor,
  escolaridade: D.RotuloEscolaridade,
  estado_civil: D.RotuloEstadoCivil,
  origem_encaminhamento: D.RotuloOrigemEncaminhamento,
  desfecho: D.RotuloDesfechoTriagem,
  classificacao_operacional: D.RotuloClassificacaoOperacional,
  forma_clinica: D.RotuloFormaClinica,
  esquema_terapeutico: D.RotuloEsquemaTerapeutico,
  tipo_alta: D.RotuloTipoAlta,
  classificacao_epidemiologica: D.RotuloClassificacaoEpidemiologica,
  modo_deteccao: D.RotuloModoDeteccao,
  tipo_reacao: D.RotuloTipoReacao,
  classificacao: D.RotuloClassificacaoReacao,
  medicacao: D.RotuloMedicacao,
  resultado_baciloscopia: D.RotuloResultadoBaciloscopia,
  resultado_teste_rapido: D.RotuloResultadoTesteRapido,
  desfecho_conduta: D.RotuloDesfechoConduta,
  tipo_contato: D.RotuloTipoContato,
  grau_parentesco: D.RotuloGrauParentesco,
  especialidade: D.RotuloEspecialidade,
  resultado_beta_hcg: D.RotuloResultadoBetaHcg,
};
const VINCULOS = new Set([
  "pessoa",
  "pessoa_nome",
  "unidade",
  "confirmacao",
  "reacao",
  "avaliacao_clinica",
  "profissional_responsavel",
  "paciente_indice",
  "contato",
  "paciente_nome",
]);

function rotulo(chave: string): string {
  return ROTULOS[chave] ?? chave.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
}

function valorTexto(chave: string, valor: unknown): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "string") {
    if (chave === "cpf") return formatarCpf(valor);
    if (chave === "telefone") return formatarTelefone(valor);
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return formatarData(valor);
    if (/^\d{4}-\d{2}-\d{2}T/.test(valor)) return new Date(valor).toLocaleString("pt-BR");
    return DOMINIOS[chave]?.[valor] ?? valor;
  }
  return String(valor);
}

function Dados({ registro }: { registro: object }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {Object.entries(registro)
        .filter(([chave]) => !chave.startsWith("id_") && !VINCULOS.has(chave))
        .map(([chave, valor]) =>
          typeof valor === "object" && valor !== null ? (
            <div key={chave} className="col-span-full border-l-2 border-slate-300 pl-3">
              <dt className="font-semibold">{rotulo(chave)}</dt>
              <dd>
                {Array.isArray(valor) ? (
                  valor.length ? (
                    valor.map((item, indice) =>
                      typeof item === "object" && item !== null ? (
                        <Dados key={indice} registro={item} />
                      ) : (
                        <span key={indice}>{valorTexto(chave, item)} </span>
                      ),
                    )
                  ) : (
                    "—"
                  )
                ) : (
                  <Dados registro={valor} />
                )}
              </dd>
            </div>
          ) : (
            <div key={chave} className="break-inside-avoid">
              <dt className="text-xs font-semibold text-slate-600">{rotulo(chave)}</dt>
              <dd className="whitespace-pre-wrap break-words text-sm">
                {valorTexto(chave, valor)}
              </dd>
            </div>
          ),
        )}
    </dl>
  );
}

export function ProntuarioImpressao() {
  const { id = "" } = useParams();
  const consulta = useQuery({
    queryKey: ["prontuario-impressao", id],
    queryFn: () => obterProntuario(id),
    enabled: id !== "",
  });
  if (consulta.isPending) return <p className="p-6">Carregando prontuário completo…</p>;
  if (consulta.isError)
    return (
      <p role="alert" className="p-6 text-red-800">
        {consulta.error.message}
      </p>
    );
  return (
    <main className="mx-auto max-w-4xl space-y-6 bg-white p-6 text-slate-900 print:max-w-none print:p-0">
      <div className="flex justify-between gap-4 print:hidden">
        <Link to={`/pacientes/${id}`} className="text-teal-800 underline">
          Voltar ao prontuário
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="rounded-md bg-teal-700 px-4 py-2 font-medium text-white"
        >
          Imprimir / salvar PDF
        </button>
      </div>
      <header className="border-b-2 border-slate-800 pb-4">
        <p className="text-sm font-semibold">VigiaHanseníase</p>
        <h1 className="text-2xl font-bold">
          Prontuário de {String(consulta.data.pessoa.nome_completo)}
        </h1>
        <p className="text-xs text-slate-600">Emitido em {new Date().toLocaleString("pt-BR")}</p>
      </header>
      <section>
        <h2 className="mb-3 text-lg font-bold">Identificação e histórico de saúde</h2>
        <Dados registro={consulta.data.pessoa} />
      </section>
      {SECOES.map(([chave, titulo]) => {
        const registros = consulta.data[chave];
        return (
          <section key={chave} className="space-y-3 border-t border-slate-300 pt-3">
            <h2 className="text-lg font-bold">{titulo}</h2>
            {Array.isArray(registros) && registros.length ? (
              registros.map((registro, i) => (
                <article key={i} className="border-b border-slate-200 pb-3">
                  <Dados registro={registro} />
                </article>
              ))
            ) : (
              <p className="text-sm text-slate-500">Sem registros.</p>
            )}
          </section>
        );
      })}
    </main>
  );
}
