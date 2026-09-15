/**
 * Interfaces das entidades do VigiaHanseníase — espelho dos serializers do DRF.
 *
 * Cada interface lista exatamente os campos que o serializer correspondente em
 * `backend/vigilancia/serializers.py` declara, na mesma ordem.
 *
 * Campos marcados `readonly` são calculados ou preenchidos pelo servidor e não
 * devem ir no corpo de um POST/PATCH. Ao montar um formulário, use
 * `Omit<IPessoa, "id_pessoa" | "idade" | "unidade_nome">` e deixe o TypeScript
 * cobrar o resto.
 *
 * As propriedades `*_nome` são conveniências de leitura que o backend resolve com
 * `select_related`: evitam uma requisição por linha nas listagens.
 */

import type { DataHoraISO, DataISO, Decimal, IdUsuario, UUID } from "./api";
import type {
  ClassificacaoEpidemiologica,
  ClassificacaoOperacional,
  ClassificacaoReacao,
  Cor,
  CorLesao,
  DesfechoConduta,
  DesfechoTriagem,
  Escolaridade,
  Especialidade,
  EsquemaTerapeutico,
  EstadoCivil,
  FormaClinica,
  GrauParentesco,
  Medicacao,
  MesAcompanhamento,
  ModoDeteccao,
  MomentoAvaliacao,
  OrigemEncaminhamento,
  ResultadoBaciloscopia,
  ResultadoBetaHcg,
  ResultadoConclusao,
  ResultadoTesteRapido,
  Sensibilidade,
  Sexo,
  SituacaoAlerta,
  StatusExame,
  StatusGeral,
  TipoAlta,
  TipoContato,
  TipoExame,
  TipoLesao,
  TipoReacao,
} from "./dominios";

/**
 * Conteúdo de uma coluna JSONB.
 *
 * Fica deliberadamente aberto: a estrutura exata dos mapas da ANS depende da lista
 * oficial de nervos e pontos de monofilamento, que ainda está pendente de validação
 * com a equipe. A tipagem será fechada na Tarefa 4.4, quando o formulário existir.
 */
export type MapaClinico = Record<string, unknown>;

/** Grau de Incapacidade Física. `null` significa "não avaliado", e não "sem incapacidade". */
export type GrauIncapacidade = 0 | 1 | 2 | null;

/* ------------------------------------------------------------------------- */

/** Ambulatório ou UBS de referência. Base da territorialização. */
export interface IUnidadeSaude {
  readonly id_unidade: UUID;
  nome_unidade: string;
  bairro: string;
}

/**
 * Cadastro central — Master Patient Index.
 *
 * Pacientes e contatos moram na mesma entidade: quando um contato monitorado
 * adoece, ele vira paciente sem cadastro novo e sem perder o histórico.
 */
export interface IPessoa {
  readonly id_pessoa: UUID;
  nome_completo: string;
  data_nascimento: DataISO;
  /** Calculada no backend — o bloqueio da farmácia depende dela (< 55 anos). */
  readonly idade: number;
  cartao_sus: string | null;
  rg: string;
  telefone: string;
  sexo: Sexo;
  nome_mae: string;
  nome_pai: string;
  estado_civil: EstadoCivil;
  cor: Cor;
  escolaridade: Escolaridade;
  endereco: string;
  bairro: string;
  municipio: string;
  ponto_referencia: string;
  status_geral: StatusGeral;
  gestante: boolean;
  trimestre_gestacao: 1 | 2 | 3 | null;
  /** Agente Comunitário de Saúde da microárea — a ponta da busca ativa. */
  acs_referencia: string;
  unidade: UUID;
  readonly unidade_nome: string;
}

/** Recepção do paciente. `DESCARTADO` encerra a jornada sem apagar o registro. */
export interface ITriagem {
  readonly id_triagem: UUID;
  data_hora_atendimento: DataHoraISO;
  origem_encaminhamento: OrigemEncaminhamento;
  desfecho: DesfechoTriagem;
  observacoes_iniciais: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
}

/** Marcação do body map. Coordenadas normalizadas de 0.0 a 1.0. */
export interface ILesao {
  readonly id_lesao: UUID;
  coordenada_x: number;
  coordenada_y: number;
  regiao_anatomica: string;
  tipo_lesao: TipoLesao;
  cor_lesao: CorLesao | "";
  prurido: boolean;
  perda_pelos: boolean;
  sensibilidade_termica: Sensibilidade;
  sensibilidade_dolorosa: Sensibilidade;
  sensibilidade_tatil: Sensibilidade;
  descricao_especifica: string;
  avaliacao_clinica: UUID;
}

/** Consulta médica. As lesões vêm aninhadas apenas para leitura. */
export interface IAvaliacaoClinica {
  readonly id_avaliacao_clinica: UUID;
  data_hora_avaliacao_clinica: DataHoraISO;
  motivo_investigacao_clinica: string;
  tempo_doenca_meses: number | null;
  historia_resumida: string;
  foco_suspeito: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  /** Gravação de lesão é feita pelo endpoint `/api/lesoes/`, não por aqui. */
  readonly lesoes: ILesao[];
}

/** Avaliação Neurológica Simplificada (ANS). */
export interface IAvaliacaoNeurologica {
  readonly id_avaliacao_neurologica: UUID;
  data_hora_avaliacao_neurologica: DataHoraISO;
  momento_avaliacao: MomentoAvaliacao;
  grau_incapacidade_olhos: GrauIncapacidade;
  grau_incapacidade_maos: GrauIncapacidade;
  grau_incapacidade_pes: GrauIncapacidade;
  /** O maior entre olhos, mãos e pés. Calculado, nunca digitado. */
  grau_incapacidade_maior: GrauIncapacidade;
  mapa_rosto_olhos: MapaClinico;
  mapa_palpacao_nervos: MapaClinico;
  mapa_forca_motora: MapaClinico;
  mapa_sensibilidade_monofilamentos: MapaClinico;
  pessoa: UUID;
  readonly pessoa_nome: string;
}

/** Exame solicitado e seu laudo. */
export interface IInvestigacaoLaboratorial {
  readonly id_investigacao_laboratorial: UUID;
  tipo_exame: TipoExame;
  status: StatusExame;
  data_solicitacao: DataISO;
  data_resultado: DataISO | null;
  resultado_conclusao: ResultadoConclusao | "";
  dados_laudo: MapaClinico;
  pessoa: UUID;
  readonly pessoa_nome: string;
}

/**
 * Ficha oficial SINAN.
 *
 * Uma pessoa pode ter mais de uma ao longo da vida: recidiva após 5 anos gera
 * notificação nova, e não edição da antiga.
 */
export interface IConfirmacaoDiagnostico {
  readonly id_confirmacao: UUID;
  numero_sinan: string | null;
  data_notificacao: DataISO;
  forma_clinica: FormaClinica;
  classificacao_operacional: ClassificacaoOperacional;
  esquema_terapeutico: EsquemaTerapeutico;
  classificacao_epidemiologica: ClassificacaoEpidemiologica;
  modo_deteccao: ModoDeteccao;
  data_alta: DataISO | null;
  tipo_alta: TipoAlta | "";
  /** Tratamento sem data de alta segue em curso. */
  readonly esta_ativo: boolean;
  pessoa: UUID;
  readonly pessoa_nome: string;
}

/** Visita mensal da PQT — a batida do relógio de 28 dias. */
export interface IRegistroDose {
  readonly id_registro_dose: UUID;
  data_visita: DataISO;
  numero_dose: number;
  /** Atenção: **string**, não number. Converta com `Number()` só ao calcular. */
  peso_atual: Decimal | null;
  tipo_cartela: string;
  dose_supervisionada_tomada: boolean;
  doses_domiciliares_entregues: number;
  presenca_reacao_adversa: boolean;
  conduta_medica: string;
  confirmacao: UUID;
  readonly paciente_nome: string;
}

/**
 * Acompanhamento preventivo do contato.
 *
 * `apresentou_sintomas` é o **único** gatilho que converte contato em paciente
 * ativo. Teste rápido reagente sozinho não converte.
 */
export interface IMonitoramentoContato {
  readonly id_monitoramento: UUID;
  data_avaliacao: DataISO;
  mes_acompanhamento: MesAcompanhamento;
  apresentou_sintomas: boolean;
  conduta: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
}

/**
 * Vínculo da árvore de contatos (tabela `possui_contato`).
 *
 * As duas pontas são `Pessoa`: é o auto-relacionamento N:M que permite ao contato
 * virar paciente preservando o histórico de vigilância.
 */
export interface IVinculoContato {
  readonly id_possui_contato: UUID;
  paciente_indice: UUID;
  readonly paciente_indice_nome: string;
  contato: UUID;
  readonly contato_nome: string;
  grau_parentesco: GrauParentesco;
  tipo_contato: TipoContato;
  data_teste_rapido: DataISO | null;
  resultado_teste_rapido: ResultadoTesteRapido | "";
  desfecho_conduta: DesfechoConduta | "";
}

/**
 * Validação mensal da enfermagem que libera a farmácia.
 *
 * `libera_dispensacao` é a decisão pronta do backend. A tela da farmácia deve
 * **ler** este campo — jamais reimplementar a regra a partir dos outros.
 */
export interface IValidacaoPlanejamentoFamiliar {
  readonly id_validacao: UUID;
  /** Sempre o dia 1 do mês de competência; o backend normaliza ao gravar. */
  mes_referencia: DataISO;
  data_beta_hcg: DataISO | null;
  resultado_beta_hcg: ResultadoBetaHcg | "";
  data_anticoncepcional: DataISO | null;
  metodo_anticoncepcional: string;
  readonly libera_dispensacao: boolean;
  observacoes: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  profissional_responsavel: IdUsuario | null;
  readonly profissional_nome: string;
}

/** Reação hansênica tratada em paralelo à PQT. */
export interface IReacaoHansenica {
  readonly id_reacao: UUID;
  tipo_reacao: TipoReacao;
  classificacao: ClassificacaoReacao;
  data_inicio: DataISO;
  data_fim: DataISO | null;
  medicacao: Medicacao | "";
  /** Reação sem data de fim segue em tratamento. */
  readonly esta_ativa: boolean;
  /** É o que aciona o bloqueio da farmácia para mulher em idade fértil. */
  readonly usa_medicamento_teratogenico: boolean;
  conduta: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  confirmacao: UUID | null;
}

/** Controle quinquenal pós-cura, ano 1 a 5. */
export interface IAcompanhamentoPosAlta {
  readonly id_acompanhamento: UUID;
  ano_acompanhamento: 1 | 2 | 3 | 4 | 5;
  data_avaliacao: DataISO;
  resultado_baciloscopia: ResultadoBaciloscopia | "";
  suspeita_falencia: boolean;
  conduta: string;
  confirmacao: UUID;
  readonly paciente_nome: string;
}

/** Aba de Serviço Social, Fisioterapia ou Psicologia no prontuário unificado. */
export interface IAtendimentoMultidisciplinar {
  readonly id_atendimento: UUID;
  especialidade: Especialidade;
  data_atendimento: DataISO;
  /** Campos variam por especialidade: renda per capita e NIS no Serviço Social, etc. */
  dados_atendimento: MapaClinico;
  evolucao: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  profissional_responsavel: IdUsuario | null;
  readonly profissional_nome: string;
}

/**
 * Linha do motor de alertas — saída de `levantar_alertas_pqt` no backend.
 *
 * Somente leitura: é um cálculo, não uma entidade persistida. A lista já chega
 * ordenada por criticidade, que é a ordem em que o dashboard deve exibir.
 */
export interface IAlertaPQT {
  readonly id_confirmacao: UUID;
  readonly id_pessoa: UUID;
  readonly paciente: string;
  readonly telefone: string;
  readonly unidade_id: UUID;
  readonly classificacao_operacional: ClassificacaoOperacional;
  readonly doses_tomadas: number;
  readonly doses_previstas: number;
  /** Última dose registrada, ou a notificação quando ainda não houve dose. */
  readonly data_referencia: DataISO;
  readonly houve_dose: boolean;
  readonly dias_desde_ultima_dose: number;
  readonly data_prevista_retorno: DataISO;
  /** Dias além da janela de 28. Nunca negativo. */
  readonly dias_de_atraso: number;
  readonly situacao: SituacaoAlerta;
}

/* --------------------------------------------------------- Sessão e painéis */

/**
 * Sessão do profissional.
 *
 * União discriminada por `autenticado`: depois de um `if (sessao.autenticado)` o
 * TypeScript garante que `usuario` e `perfis` existem, sem precisar de `!`.
 */
export type ISessao =
  | { autenticado: false; usuario: null; perfis: [] }
  | {
      autenticado: true;
      usuario: string;
      nome: string;
      perfis: string[];
      e_administrador: boolean;
    };

/** Contadores do painel, calculados pelo backend. */
export interface IResumoAlertas {
  total: number;
  em_dia: number;
  amarelo: number;
  vermelho: number;
}

/** Resposta de `GET /api/alertas/pqt/`. */
export interface IPainelAlertas {
  gerado_em: DataISO;
  resumo: IResumoAlertas;
  alertas: IAlertaPQT[];
}

/* ------------------------------------------------------------- Payloads */

/**
 * Corpos de escrita: a entidade sem o que o servidor calcula ou preenche.
 *
 * Deixar o `Omit` explícito aqui — em vez de repeti-lo em cada formulário — faz o
 * compilador cobrar campo novo assim que ele aparece no serializer.
 */
export type PayloadPessoa = Omit<IPessoa, "id_pessoa" | "idade" | "unidade_nome">;
export type PayloadTriagem = Omit<ITriagem, "id_triagem" | "pessoa_nome">;
export type PayloadAvaliacaoClinica = Omit<
  IAvaliacaoClinica,
  "id_avaliacao_clinica" | "pessoa_nome" | "lesoes"
>;
export type PayloadLesao = Omit<ILesao, "id_lesao">;
