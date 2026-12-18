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
  Monofilamento,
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
  TipoFeedback,
  TipoLesao,
  TipoReacao,
} from "./dominios";

/**
 * Conteúdo livre de uma coluna JSONB.
 *
 * Usado só onde o formato varia por natureza — laudo de exame e ficha
 * multidisciplinar. Os mapas da ANS, que eram assim até a Tarefa 4.4, agora têm
 * tipo próprio logo abaixo.
 */
export type MapaClinico = Record<string, unknown>;

/* ------------------------------------------ Mapas da ANS (espelham ans.py) */

/** Lado de um par; os mapas do nariz, olhos e pés usam o masculino. */
export interface IBilateral<T> {
  direito: T;
  esquerdo: T;
}
/** A mão é feminina: `direita` / `esquerda`. */
export interface IBilateralMao<T> {
  direita: T;
  esquerda: T;
}

/** Um olho. Booleanos são os S/N do formulário. */
export interface IAchadosOlho {
  diminuicao_sensibilidade_cornea: boolean;
  diminuicao_forca_palpebras: boolean;
  lagoftalmo: boolean;
  fenda_sem_forca_mm: number | null;
  /** Anotação de avaliações antigas. */
  fecha_sem_forca?: string;
  /** Fenda ao fechar com força, em mm. Maior que 0 = lagoftalmo (grau 2). */
  fenda_mm: number | null;
  triquiase: boolean;
  ectropio: boolean;
  opacidade_corneana: boolean;
  /** Decimal, tabela de optotipos "E" a 3 m. Abaixo de 0,1 = grau 2. */
  acuidade_visual: number | null;
  [item: string]: boolean | string | number | null | undefined;
}

export interface IMapaRostoOlhos {
  nariz: { queixas: string } & IBilateral<Record<string, boolean>>;
  olhos: { queixas: string } & IBilateral<IAchadosOlho>;
}

/** Alterações combináveis (E, D, C). Nenhuma marcada = Normal. */
export type IPalpacaoNervo = Record<string, boolean>;

/** Nervo → lados. Os nervos de cada membro vêm de `/api/ans/estrutura/`. */
export type INervosDoMembro = Record<string, IBilateral<IPalpacaoNervo>>;

export interface IMapaPalpacaoNervos {
  membros_superiores: INervosDoMembro;
  membros_inferiores: INervosDoMembro;
}

/** Força e deficiências visíveis de uma mão ou de um pé. */
export interface ISegmentoMotor {
  /** Ação testada → força de 0 a 5. */
  forca: Record<string, number>;
  /** Mão/pé caído, atrofia muscular. Qualquer um verdadeiro caracteriza grau 2. */
  achados: Record<string, boolean>;
}

export interface IMapaForcaMotora {
  maos: { queixas: string } & IBilateralMao<ISegmentoMotor>;
  pes: { queixas: string } & IBilateral<ISegmentoMotor>;
}

/** Símbolo anotado sobre o desenho, em coordenadas normalizadas (0 a 1). */
export interface IAnotacaoANS {
  tipo: string;
  x?: number;
  y?: number;
}

/** Sensibilidade de uma mão ou de um pé. Ponto `null` = não testado. */
export interface ISensibilidadeLado {
  pontos: Record<string, Monofilamento | null>;
  anotacoes: IAnotacaoANS[];
}

export interface IMapaMonofilamentos {
  maos: IBilateralMao<ISensibilidadeLado>;
  pes: IBilateral<ISensibilidadeLado>;
}

export interface IItemANS {
  chave: string;
  rotulo: string;
}

/**
 * Ponto de teste do desenho oficial. `x`/`y` vão de 0 a 1 sobre o desenho do lado
 * direito; o esquerdo é o espelho. `dorsal` é o ponto fora da palma/planta.
 */
export interface IPontoSensitivo extends IItemANS {
  nervo: string;
  x: number;
  y: number;
  dorsal: boolean;
}

/**
 * Desenho da ANS servido por `GET /api/ans/estrutura/`, com os rótulos.
 *
 * O formulário é montado a partir daqui em vez de repetir as listas em TypeScript:
 * assim a tela e o cálculo do GIF não podem divergir.
 */
export interface IEstruturaANS {
  itens_nariz: IItemANS[];
  achados_olho_grau_1: IItemANS[];
  achados_olho_grau_2: IItemANS[];
  acuidade_grau_2: number;
  nervos_membros_superiores: IItemANS[];
  nervos_membros_inferiores: IItemANS[];
  alteracoes_nervo: (IItemANS & { sigla: string })[];
  acoes_mao: (IItemANS & { nervo: string })[];
  acoes_pe: (IItemANS & { nervo: string })[];
  escala_forca: { valor: number; rotulo: string }[];
  forca_normal: number;
  achados_mao: IItemANS[];
  achados_pe: IItemANS[];
  pontos_mao: IPontoSensitivo[];
  pontos_pe: IPontoSensitivo[];
  monofilamentos: { chave: Monofilamento; rotulo: string }[];
  limiar_normal: Monofilamento;
  anotacoes: (IItemANS & { simbolo: string; grau_2_direto: boolean })[];
  /** Legenda oficial do GIF, para consulta. Quem decide o grau é o backend. */
  criterios_gif: {
    graus: { grau: 0 | 1 | 2; olhos: string; maos: string; pes: string }[];
    notas: string[];
  };
  ficha_em_branco: {
    mapa_rosto_olhos: IMapaRostoOlhos;
    mapa_palpacao_nervos: IMapaPalpacaoNervos;
    mapa_forca_motora: IMapaForcaMotora;
    mapa_sensibilidade_monofilamentos: IMapaMonofilamentos;
  };
}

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
  /** Só dígitos; o backend confere o dígito verificador. */
  cpf: string | null;
  rg: string;
  telefone: string;
  sexo: Sexo;
  nome_mae: string;
  nome_pai: string;
  alergias_medicamentosas: boolean | null;
  descricao_alergias_medicamentosas: string;
  comorbidades: boolean | null;
  descricao_comorbidades: string;
  medicamentos_em_uso: boolean | null;
  descricao_medicamentos_em_uso: string;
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
  readonly grau_incapacidade_olhos: GrauIncapacidade;
  readonly grau_incapacidade_maos: GrauIncapacidade;
  readonly grau_incapacidade_pes: GrauIncapacidade;
  /** O maior entre olhos, mãos e pés. Calculado no backend, nunca digitado. */
  readonly grau_incapacidade_maior: GrauIncapacidade;
  /** Grau por lado — D(a) E(b) olhos, D(c) E(d) mãos, D(e) E(f) pés. */
  readonly grau_incapacidade_olho_direito: GrauIncapacidade;
  readonly grau_incapacidade_olho_esquerdo: GrauIncapacidade;
  readonly grau_incapacidade_mao_direita: GrauIncapacidade;
  readonly grau_incapacidade_mao_esquerda: GrauIncapacidade;
  readonly grau_incapacidade_pe_direito: GrauIncapacidade;
  readonly grau_incapacidade_pe_esquerdo: GrauIncapacidade;
  /** a+b+c+d+e+f, de 0 a 12. `null` se algum lado não foi avaliado. */
  readonly soma_graus_incapacidade: number | null;
  /** Soma comparada com a ANS anterior do paciente. `null` sem as duas somas. */
  readonly evolucao_soma: "PIOROU" | "MELHOROU" | "IGUAL" | null;
  mapa_rosto_olhos: IMapaRostoOlhos;
  mapa_palpacao_nervos: IMapaPalpacaoNervos;
  mapa_forca_motora: IMapaForcaMotora;
  mapa_sensibilidade_monofilamentos: IMapaMonofilamentos;
  observacoes: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  /** Assinatura da ficha: o backend grava quem está logado. */
  profissional_responsavel: IdUsuario | null;
  readonly profissional_nome: string | null;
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
  baciloscopia_diagnostico: Decimal | null;
  baciloscopia_alta: Decimal | null;
  readonly proxima_baciloscopia: DataISO | null;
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
  /** Situação atual do contato (`Pessoa.status_geral`), só leitura. */
  readonly contato_status: StatusGeral;
  grau_parentesco: GrauParentesco;
  tipo_contato: TipoContato;
  data_teste_rapido: DataISO | null;
  resultado_teste_rapido: ResultadoTesteRapido | "";
  desfecho_conduta: DesfechoConduta | "";
  conduta_outra: string;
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
  medicacao_outra: string;
  /** Reação sem data de fim segue em tratamento. */
  readonly esta_ativa: boolean;
  /** É o que aciona o bloqueio da farmácia para mulher em idade fértil. */
  readonly usa_medicamento_teratogenico: boolean;
  conduta: string;
  pessoa: UUID;
  readonly pessoa_nome: string;
  confirmacao: UUID | null;
}

export interface IDispensacaoReacao {
  readonly id_dispensacao: UUID;
  reacao: UUID;
  data_dispensacao: DataISO;
  readonly medicacao: Medicacao;
  readonly medicacao_outra: string;
  quantidade: number;
  observacoes: string;
}

export type PayloadDispensacaoReacao = Omit<
  IDispensacaoReacao,
  "id_dispensacao" | "medicacao" | "medicacao_outra"
>;

/** Controle quinquenal pós-cura, ano 1 a 5. */
export interface IAcompanhamentoPosAlta {
  readonly id_acompanhamento: UUID;
  ano_acompanhamento: number;
  data_avaliacao: DataISO;
  resultado_baciloscopia: ResultadoBaciloscopia | "";
  indice_baciloscopico: Decimal | null;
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
      /**
       * Banco de testes da conta na versão de testes (ADR 08); `null` fora dela.
       * Só para exibir: quem escolhe o banco é o backend, pela sessão.
       */
      banco: string | null;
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

/* ------------------------------------------------------ Painel de indicadores */

/** Uma fatia de distribuição: domínio fechado vem completo (com zeros), na ordem do domínio. */
export interface IFatia {
  chave: string;
  rotulo: string;
  total: number;
}

/** Indicador do MS. `valor` é porcentagem com uma casa; `null` = denominador zero. */
export interface IIndicadorMS {
  chave: string;
  titulo: string;
  valor: number | null;
  numerador: number;
  denominador: number;
  formula: string;
}

export interface IPontoSerieMensal {
  mes: string; // "YYYY-MM"
  PB: number;
  MB: number;
}

export interface IPerfilEpidemiologico {
  total_notificacoes: number;
  por_forma_clinica: IFatia[];
  por_classificacao_operacional: IFatia[];
  por_classificacao_epidemiologica: IFatia[];
  por_modo_deteccao: IFatia[];
  por_sexo: IFatia[];
  por_faixa_etaria: IFatia[];
  por_bairro: IFatia[];
  por_unidade: IFatia[];
  gif_no_diagnostico: IFatia[];
  serie_mensal: IPontoSerieMensal[];
}

export interface IDesfechos {
  total_altas: number;
  altas_por_tipo: IFatia[];
  em_tratamento: number;
  doses_registradas: number;
  doses_com_reacao_adversa: number;
  total_reacoes: number;
  reacoes_por_tipo: IFatia[];
  reacoes_por_classificacao: IFatia[];
  reacoes_por_medicacao: IFatia[];
}

export interface IProducao {
  triagens: number;
  triagens_por_desfecho: IFatia[];
  triagens_por_origem: IFatia[];
  avaliacoes_clinicas: number;
  avaliacoes_neurologicas: number;
  atendimentos_multidisciplinares: number;
  multidisciplinar_por_especialidade: IFatia[];
  contatos: {
    registrados: number;
    testados: number;
    reagentes: number;
    em_monitoramento: number;
    por_desfecho_conduta: IFatia[];
  };
}

export interface IItemPendencia {
  id_pessoa: UUID;
  nome: string;
  detalhe: string;
}

export interface IPendencia {
  chave: string;
  titulo: string;
  descricao: string;
  gravidade: "alta" | "media" | "baixa";
  total: number;
  /** Lista nominal, limitada no backend; `total` continua exato. */
  itens: IItemPendencia[];
}

/** Resposta de `GET /api/indicadores/`. */
export interface IPainelIndicadores {
  periodo: { inicio: DataISO; fim: DataISO };
  gerado_em: DataISO;
  indicadores_ms: IIndicadorMS[];
  epidemiologico: IPerfilEpidemiologico;
  desfechos: IDesfechos;
  producao: IProducao;
  pendencias: IPendencia[];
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
export type PayloadConfirmacaoDiagnostico = Omit<
  IConfirmacaoDiagnostico,
  "id_confirmacao" | "pessoa_nome" | "esta_ativo" | "proxima_baciloscopia"
>;
export type PayloadAvaliacaoNeurologica = Omit<
  IAvaliacaoNeurologica,
  | "id_avaliacao_neurologica"
  | "pessoa_nome"
  | "profissional_responsavel"
  | "profissional_nome"
  | "grau_incapacidade_olhos"
  | "grau_incapacidade_maos"
  | "grau_incapacidade_pes"
  | "grau_incapacidade_maior"
  | "grau_incapacidade_olho_direito"
  | "grau_incapacidade_olho_esquerdo"
  | "grau_incapacidade_mao_direita"
  | "grau_incapacidade_mao_esquerda"
  | "grau_incapacidade_pe_direito"
  | "grau_incapacidade_pe_esquerdo"
  | "soma_graus_incapacidade"
  | "evolucao_soma"
>;

/* --------------------------------- Fichas multidisciplinares (espelham o backend) */

/** Controle que o frontend desenha para cada campo da ficha. */
export type TipoCampoFicha =
  | "texto"
  | "booleano"
  | "numero"
  | "inteiro"
  | "opcao"
  /** Derivado pelo backend: exibido, nunca editável. */
  | "calculado";

export interface ICampoFicha {
  chave: string;
  rotulo: string;
  tipo: TipoCampoFicha;
  dica?: string;
  passo?: string;
  minimo?: number;
  opcoes?: { valor: string; rotulo: string }[];
}

/**
 * Desenho das fichas, servido por `GET /api/multidisciplinar/estrutura/`.
 *
 * O formulário é gerado a partir daqui. Acrescentar um campo em
 * `vigilancia/multidisciplinar.py` o faz aparecer na tela sem tocar em TypeScript.
 */
export interface IEstruturaMultidisciplinar {
  fichas: Record<Especialidade, ICampoFicha[]>;
  em_branco: Record<Especialidade, MapaClinico>;
}

export type PayloadAtendimentoMultidisciplinar = Omit<
  IAtendimentoMultidisciplinar,
  "id_atendimento" | "pessoa_nome" | "profissional_nome"
>;

/* ------------------------------------------------------ Farmácia protegida */

/**
 * Decisão do backend sobre entregar a PQT — `GET /api/farmacia/dispensacao/`.
 *
 * `aplica_regra` separa "a regra não alcança esta paciente" de "alcança e foi
 * cumprida". A tela precisa dizer qual é qual, senão a equipe não entende por que às
 * vezes aparece exigência e às vezes não.
 *
 * **Nunca reimplemente esta decisão no frontend.** Consultar é conveniência; a recusa
 * de verdade acontece no POST de `/api/registros-doses/`.
 */
export interface IDecisaoDispensacao {
  readonly paciente: string;
  readonly idade: number;
  readonly sexo: Sexo;
  readonly liberado: boolean;
  readonly aplica_regra: boolean;
  readonly motivo: string;
  readonly pendencias: string[];
  readonly medicacoes_teratogenicas: string[];
  readonly mes_referencia: DataISO;
  readonly validacao_id: UUID | null;
}

export type PayloadRegistroDose = Omit<IRegistroDose, "id_registro_dose" | "paciente_nome">;
export type PayloadValidacaoPlanejamentoFamiliar = Omit<
  IValidacaoPlanejamentoFamiliar,
  "id_validacao" | "pessoa_nome" | "profissional_nome" | "libera_dispensacao"
>;

/* ------------------------------------------------- Vigilância de longo prazo */

export type PayloadVinculoContato = Omit<
  IVinculoContato,
  "id_possui_contato" | "paciente_indice_nome" | "contato_nome" | "contato_status"
>;
/**
 * Cadastro de contato novo pela árvore (`POST /api/contatos/cadastrar/`): a ficha da
 * pessoa mais os campos do vínculo, num corpo só. Sem `status_geral` — a API grava
 * `CONTATO` e ignora qualquer situação enviada.
 */
export type PayloadCadastroContato = Omit<PayloadPessoa, "status_geral"> &
  Pick<PayloadVinculoContato, "paciente_indice" | "grau_parentesco" | "tipo_contato">;
export type PayloadMonitoramentoContato = Omit<
  IMonitoramentoContato,
  "id_monitoramento" | "pessoa_nome"
>;
/** `classificacao` sai do payload: é derivada no backend pela distância até a cura. */
export type PayloadReacaoHansenica = Omit<
  IReacaoHansenica,
  "id_reacao" | "pessoa_nome" | "classificacao" | "esta_ativa" | "usa_medicamento_teratogenico"
>;
export type PayloadAcompanhamentoPosAlta = Omit<
  IAcompanhamentoPosAlta,
  "id_acompanhamento" | "paciente_nome"
>;

/* ------------------------------------------------ Versão de testes (ADR 08) */

/** Relato enviado pelo botão flutuante; conta e banco são preenchidos pelo servidor. */
export interface IFeedbackTeste {
  id_feedback: UUID;
  tipo: TipoFeedback;
  mensagem: string;
  rota_atual: string;
  banco: string;
  criado_em: DataHoraISO;
}
export type PayloadFeedbackTeste = Pick<IFeedbackTeste, "tipo" | "mensagem" | "rota_atual">;
