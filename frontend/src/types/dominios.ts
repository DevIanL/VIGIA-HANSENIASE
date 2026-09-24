/**
 * Domínios fechados do VigiaHanseníase — espelho dos `TextChoices` do backend.
 *
 * **Por que não usamos `enum` do TypeScript:** o `tsconfig.app.json` liga
 * `erasableSyntaxOnly`, então `enum` simplesmente não compila neste projeto. O
 * padrão aqui é objeto `as const` + union type derivado, que gera exatamente o
 * mesmo rigor de tipo sem emitir código em tempo de execução.
 *
 * **Por que existem os `Rotulo*`:** os serializers enviam o valor cru
 * (`"EM_TRATAMENTO"`), e não o texto de exibição — decisão da Tarefa 2.1, para não
 * inflar o payload. A tradução para português mora aqui, em um lugar só.
 *
 * Campos que o backend declara como `blank=True` também aceitam string vazia. Nas
 * interfaces de `entidades.ts` isso aparece explicitamente como `Tipo | ""`.
 */

/** Par valor/rótulo pronto para alimentar um `<select>`. */
export interface IOpcao<T extends string> {
  valor: T;
  rotulo: string;
}

/**
 * Converte um mapa de rótulos na lista que os formulários das Telas 4.3 a 4.7
 * consomem, evitando que cada tela reescreva o mesmo `Object.entries`.
 */
export function opcoes<T extends string>(rotulos: Record<T, string>): IOpcao<T>[] {
  return (Object.entries(rotulos) as [T, string][]).map(([valor, rotulo]) => ({
    valor,
    rotulo,
  }));
}

/* ------------------------------------------------------------------ Pessoa */

export const Sexo = { MASCULINO: "M", FEMININO: "F" } as const;
export type Sexo = (typeof Sexo)[keyof typeof Sexo];
export const RotuloSexo: Record<Sexo, string> = { M: "Masculino", F: "Feminino" };

export const EstadoCivil = {
  SOLTEIRO: "SOLTEIRO",
  CASADO: "CASADO",
  UNIAO_CONSENSUAL: "UNIAO_CONSENSUAL",
  SEPARADO: "SEPARADO",
  VIUVO: "VIUVO",
  IGNORADO: "IGNORADO",
} as const;
export type EstadoCivil = (typeof EstadoCivil)[keyof typeof EstadoCivil];
export const RotuloEstadoCivil: Record<EstadoCivil, string> = {
  SOLTEIRO: "Solteiro(a)",
  CASADO: "Casado(a)",
  UNIAO_CONSENSUAL: "União consensual",
  SEPARADO: "Separado(a) / Divorciado(a)",
  VIUVO: "Viúvo(a)",
  IGNORADO: "Ignorado",
};

/** Classificação de cor/raça do IBGE, conforme a ficha do SINAN. */
export const Cor = {
  BRANCA: "BRANCA",
  PRETA: "PRETA",
  PARDA: "PARDA",
  AMARELA: "AMARELA",
  INDIGENA: "INDIGENA",
  IGNORADA: "IGNORADA",
} as const;
export type Cor = (typeof Cor)[keyof typeof Cor];
export const RotuloCor: Record<Cor, string> = {
  BRANCA: "Branca",
  PRETA: "Preta",
  PARDA: "Parda",
  AMARELA: "Amarela",
  INDIGENA: "Indígena",
  IGNORADA: "Ignorada",
};

export const Escolaridade = {
  ANALFABETO: "ANALFABETO",
  FUND_1_4_INCOMPLETO: "FUND_1_4_INCOMPLETO",
  FUND_4_COMPLETO: "FUND_4_COMPLETO",
  FUND_5_8_INCOMPLETO: "FUND_5_8_INCOMPLETO",
  FUND_COMPLETO: "FUND_COMPLETO",
  MEDIO_INCOMPLETO: "MEDIO_INCOMPLETO",
  MEDIO_COMPLETO: "MEDIO_COMPLETO",
  SUPERIOR_INCOMPLETO: "SUPERIOR_INCOMPLETO",
  SUPERIOR_COMPLETO: "SUPERIOR_COMPLETO",
  NAO_SE_APLICA: "NAO_SE_APLICA",
  IGNORADO: "IGNORADO",
} as const;
export type Escolaridade = (typeof Escolaridade)[keyof typeof Escolaridade];
export const RotuloEscolaridade: Record<Escolaridade, string> = {
  ANALFABETO: "Analfabeto",
  FUND_1_4_INCOMPLETO: "1ª a 4ª série incompleta do fundamental",
  FUND_4_COMPLETO: "4ª série completa do fundamental",
  FUND_5_8_INCOMPLETO: "5ª a 8ª série incompleta do fundamental",
  FUND_COMPLETO: "Ensino fundamental completo",
  MEDIO_INCOMPLETO: "Ensino médio incompleto",
  MEDIO_COMPLETO: "Ensino médio completo",
  SUPERIOR_INCOMPLETO: "Educação superior incompleta",
  SUPERIOR_COMPLETO: "Educação superior completa",
  NAO_SE_APLICA: "Não se aplica",
  IGNORADO: "Ignorado",
};

/**
 * Situação da pessoa no ambulatório.
 *
 * `DESCARTADO` existe porque o caso descartado **permanece** no banco alimentando
 * a estatística de produtividade; `POS_ALTA` marca quem entrou no controle
 * quinquenal. Nenhum dos dois some da base.
 */
export const StatusGeral = {
  SUSPEITO: "SUSPEITO",
  CONTATO: "CONTATO",
  EM_TRATAMENTO: "EM_TRATAMENTO",
  MONITORAMENTO: "MONITORAMENTO",
  DESCARTADO: "DESCARTADO",
  POS_ALTA: "POS_ALTA",
  ABANDONO: "ABANDONO",
  OBITO: "OBITO",
  TRANSFERIDO: "TRANSFERIDO",
} as const;
export type StatusGeral = (typeof StatusGeral)[keyof typeof StatusGeral];
export const RotuloStatusGeral: Record<StatusGeral, string> = {
  SUSPEITO: "Suspeito",
  CONTATO: "Contato em vigilância",
  EM_TRATAMENTO: "Em tratamento",
  MONITORAMENTO: "Monitoramento de contato",
  DESCARTADO: "Descartado",
  POS_ALTA: "Pós-alta (controle quinquenal)",
  ABANDONO: "Abandono de tratamento",
  OBITO: "Óbito",
  TRANSFERIDO: "Transferido para outro serviço",
};

/* ----------------------------------------------------------------- Triagem */

export const OrigemEncaminhamento = {
  DEMANDA_ESPONTANEA: "DEMANDA_ESPONTANEA",
  UBS: "UBS",
  BUSCA_ATIVA: "BUSCA_ATIVA",
  CONTATO_INTRADOMICILIAR: "CONTATO_INTRADOMICILIAR",
  OUTRO_SERVICO: "OUTRO_SERVICO",
} as const;
export type OrigemEncaminhamento =
  (typeof OrigemEncaminhamento)[keyof typeof OrigemEncaminhamento];
export const RotuloOrigemEncaminhamento: Record<OrigemEncaminhamento, string> = {
  DEMANDA_ESPONTANEA: "Demanda espontânea",
  UBS: "Encaminhado pela UBS",
  BUSCA_ATIVA: "Busca ativa / ACS",
  CONTATO_INTRADOMICILIAR: "Contato intradomiciliar",
  OUTRO_SERVICO: "Outro serviço de saúde",
};

export const DesfechoTriagem = {
  ENCAMINHADO_CONSULTA: "ENCAMINHADO_CONSULTA",
  DESCARTADO: "DESCARTADO",
} as const;
export type DesfechoTriagem = (typeof DesfechoTriagem)[keyof typeof DesfechoTriagem];
export const RotuloDesfechoTriagem: Record<DesfechoTriagem, string> = {
  ENCAMINHADO_CONSULTA: "Encaminhado para consulta",
  DESCARTADO: "Descartado",
};

/* -------------------------------------------------------- Body map (lesões) */

export const TipoLesao = {
  MACULA: "MACULA",
  PAPULA: "PAPULA",
  PLACA: "PLACA",
  NODULO: "NODULO",
  INFILTRACAO: "INFILTRACAO",
  TUBERCULO: "TUBERCULO",
  OUTRO: "OUTRO",
} as const;
export type TipoLesao = (typeof TipoLesao)[keyof typeof TipoLesao];
export const RotuloTipoLesao: Record<TipoLesao, string> = {
  MACULA: "Mácula",
  PAPULA: "Pápula",
  PLACA: "Placa",
  NODULO: "Nódulo",
  INFILTRACAO: "Infiltração",
  TUBERCULO: "Tubérculo",
  OUTRO: "Outro",
};

export const CorLesao = {
  HIPOCROMICA: "HIPOCROMICA",
  ERITEMATOSA: "ERITEMATOSA",
  ACASTANHADA: "ACASTANHADA",
  ERITEMATO_ACASTANHADA: "ERITEMATO_ACASTANHADA",
  NORMOCROMICA: "NORMOCROMICA",
} as const;
export type CorLesao = (typeof CorLesao)[keyof typeof CorLesao];
export const RotuloCorLesao: Record<CorLesao, string> = {
  HIPOCROMICA: "Hipocrômica",
  ERITEMATOSA: "Eritematosa",
  ACASTANHADA: "Acastanhada",
  ERITEMATO_ACASTANHADA: "Eritemato-acastanhada",
  NORMOCROMICA: "Normocrômica",
};

/** Resultado dos testes de sensibilidade térmica, dolorosa e tátil. */
export const Sensibilidade = {
  PRESERVADA: "PRESERVADA",
  DIMINUIDA: "DIMINUIDA",
  AUSENTE: "AUSENTE",
  NAO_TESTADA: "NAO_TESTADA",
} as const;
export type Sensibilidade = (typeof Sensibilidade)[keyof typeof Sensibilidade];
export const RotuloSensibilidade: Record<Sensibilidade, string> = {
  PRESERVADA: "Preservada",
  DIMINUIDA: "Diminuída",
  AUSENTE: "Ausente",
  NAO_TESTADA: "Não testada",
};

/* ------------------------------------------------ Avaliação neurológica (ANS) */

export const MomentoAvaliacao = {
  INICIAL: "INICIAL",
  RETORNO: "RETORNO",
  ALTA: "ALTA",
} as const;
export type MomentoAvaliacao = (typeof MomentoAvaliacao)[keyof typeof MomentoAvaliacao];
export const RotuloMomentoAvaliacao: Record<MomentoAvaliacao, string> = {
  INICIAL: "Inicial / Diagnóstico",
  RETORNO: "Retorno",
  ALTA: "Alta",
};

/** Grau de Incapacidade Física. Sempre **calculado** pelo backend, nunca digitado. */
export const RotuloGrauIncapacidade: Record<0 | 1 | 2, string> = {
  0: "Grau 0 — sem incapacidade",
  1: "Grau 1 — diminuição ou perda de sensibilidade",
  2: "Grau 2 — deformidade ou dano visível",
};

/* ------------------------------------------------- Investigação laboratorial */

export const TipoExame = {
  BACILOSCOPIA: "BACILOSCOPIA",
  BIOPSIA: "BIOPSIA",
  EXAME_SANGUE: "EXAME_SANGUE",
  OUTRO: "OUTRO",
} as const;
export type TipoExame = (typeof TipoExame)[keyof typeof TipoExame];
export const RotuloTipoExame: Record<TipoExame, string> = {
  BACILOSCOPIA: "Baciloscopia",
  BIOPSIA: "Biópsia",
  EXAME_SANGUE: "Exame de sangue",
  OUTRO: "Outro",
};

export const StatusExame = {
  SOLICITADO: "SOLICITADO",
  CONCLUIDO: "CONCLUIDO",
  CANCELADO: "CANCELADO",
} as const;
export type StatusExame = (typeof StatusExame)[keyof typeof StatusExame];
export const RotuloStatusExame: Record<StatusExame, string> = {
  SOLICITADO: "Solicitado",
  CONCLUIDO: "Concluído",
  CANCELADO: "Cancelado",
};

export const ResultadoConclusao = {
  POSITIVO: "POSITIVO",
  NEGATIVO: "NEGATIVO",
  INCONCLUSIVO: "INCONCLUSIVO",
} as const;
export type ResultadoConclusao = (typeof ResultadoConclusao)[keyof typeof ResultadoConclusao];
export const RotuloResultadoConclusao: Record<ResultadoConclusao, string> = {
  POSITIVO: "Positivo",
  NEGATIVO: "Negativo",
  INCONCLUSIVO: "Inconclusivo",
};

/* ------------------------------------------------ Confirmação de diagnóstico */

export const FormaClinica = {
  INDETERMINADA: "INDETERMINADA",
  TUBERCULOIDE: "TUBERCULOIDE",
  DIMORFA: "DIMORFA",
  VIRCHOWIANA: "VIRCHOWIANA",
  NEURAL_PURA: "NEURAL_PURA",
} as const;
export type FormaClinica = (typeof FormaClinica)[keyof typeof FormaClinica];
export const RotuloFormaClinica: Record<FormaClinica, string> = {
  INDETERMINADA: "Indeterminada",
  TUBERCULOIDE: "Tuberculóide",
  DIMORFA: "Dimorfa",
  VIRCHOWIANA: "Virchowiana",
  NEURAL_PURA: "Neural pura",
};

export const ClassificacaoOperacional = { PB: "PB", MB: "MB" } as const;
export type ClassificacaoOperacional =
  (typeof ClassificacaoOperacional)[keyof typeof ClassificacaoOperacional];
export const RotuloClassificacaoOperacional: Record<ClassificacaoOperacional, string> = {
  PB: "Paucibacilar",
  MB: "Multibacilar",
};

export const EsquemaTerapeutico = {
  PQT_PB: "PQT_PB",
  PQT_MB: "PQT_MB",
  PQT_U: "PQT_U",
} as const;
export type EsquemaTerapeutico = (typeof EsquemaTerapeutico)[keyof typeof EsquemaTerapeutico];
export const RotuloEsquemaTerapeutico: Record<EsquemaTerapeutico, string> = {
  PQT_PB: "PQT-PB (6 doses)",
  PQT_MB: "PQT-MB (12 doses)",
  PQT_U: "PQT-U (esquema único)",
};

/** Quantas doses cada esquema prevê — espelha `DOSES_PREVISTAS` em `tasks.py`. */
export const DosesPrevistas: Record<EsquemaTerapeutico, number> = {
  PQT_PB: 6,
  PQT_MB: 12,
  PQT_U: 6,
};

export const ClassificacaoEpidemiologica = {
  CASO_NOVO: "CASO_NOVO",
  RECIDIVA: "RECIDIVA",
  TRANSFERENCIA: "TRANSFERENCIA",
} as const;
export type ClassificacaoEpidemiologica =
  (typeof ClassificacaoEpidemiologica)[keyof typeof ClassificacaoEpidemiologica];
export const RotuloClassificacaoEpidemiologica: Record<ClassificacaoEpidemiologica, string> = {
  CASO_NOVO: "Caso novo",
  RECIDIVA: "Recidiva",
  TRANSFERENCIA: "Transferência",
};

export const ModoDeteccao = {
  ENCAMINHAMENTO: "ENCAMINHAMENTO",
  DEMANDA_ESPONTANEA: "DEMANDA_ESPONTANEA",
  EXAME_COLETIVIDADE: "EXAME_COLETIVIDADE",
  EXAME_CONTATOS: "EXAME_CONTATOS",
  OUTRO: "OUTRO",
} as const;
export type ModoDeteccao = (typeof ModoDeteccao)[keyof typeof ModoDeteccao];
export const RotuloModoDeteccao: Record<ModoDeteccao, string> = {
  ENCAMINHAMENTO: "Encaminhamento",
  DEMANDA_ESPONTANEA: "Demanda espontânea",
  EXAME_COLETIVIDADE: "Exame de coletividade",
  EXAME_CONTATOS: "Exame de contatos",
  OUTRO: "Outro modo",
};

export const TipoAlta = {
  CURA: "CURA",
  ABANDONO: "ABANDONO",
  OBITO: "OBITO",
  TRANSFERENCIA: "TRANSFERENCIA",
  ERRO_DIAGNOSTICO: "ERRO_DIAGNOSTICO",
} as const;
export type TipoAlta = (typeof TipoAlta)[keyof typeof TipoAlta];
export const RotuloTipoAlta: Record<TipoAlta, string> = {
  CURA: "Cura",
  ABANDONO: "Abandono",
  OBITO: "Óbito",
  TRANSFERENCIA: "Transferência",
  ERRO_DIAGNOSTICO: "Erro de diagnóstico",
};

/* ------------------------------------------------------ Contatos e vigilância */

/** Mês de retorno do monitoramento. É `IntegerChoices` no backend: chega como número. */
export const MesAcompanhamento = { MES_3: 3, MES_6: 6, MES_12: 12 } as const;
export type MesAcompanhamento = (typeof MesAcompanhamento)[keyof typeof MesAcompanhamento];
export const RotuloMesAcompanhamento: Record<MesAcompanhamento, string> = {
  3: "3 meses",
  6: "6 meses",
  12: "12 meses",
};

export const GrauParentesco = {
  CONJUGE: "CONJUGE",
  FILHO: "FILHO",
  PAI: "PAI",
  MAE: "MAE",
  IRMAO: "IRMAO",
  AVO: "AVO",
  NETO: "NETO",
  OUTRO_FAMILIAR: "OUTRO_FAMILIAR",
  SEM_PARENTESCO: "SEM_PARENTESCO",
} as const;
export type GrauParentesco = (typeof GrauParentesco)[keyof typeof GrauParentesco];
export const RotuloGrauParentesco: Record<GrauParentesco, string> = {
  CONJUGE: "Cônjuge / companheiro(a)",
  FILHO: "Filho(a)",
  PAI: "Pai",
  MAE: "Mãe",
  IRMAO: "Irmão / irmã",
  AVO: "Avô / avó",
  NETO: "Neto(a)",
  OUTRO_FAMILIAR: "Outro familiar",
  SEM_PARENTESCO: "Sem parentesco",
};

export const TipoContato = { DOMICILIAR: "DOMICILIAR", SOCIAL: "SOCIAL" } as const;
export type TipoContato = (typeof TipoContato)[keyof typeof TipoContato];
export const RotuloTipoContato: Record<TipoContato, string> = {
  DOMICILIAR: "Domiciliar",
  SOCIAL: "Social",
};

/**
 * Resultado do teste rápido do contato.
 *
 * `REAGENTE` **não** converte o contato em paciente ativo: ele entra em
 * monitoramento preventivo e só vira paciente com sintoma clínico.
 */
export const ResultadoTesteRapido = {
  REAGENTE: "REAGENTE",
  NAO_REAGENTE: "NAO_REAGENTE",
  INCONCLUSIVO: "INCONCLUSIVO",
} as const;
export type ResultadoTesteRapido =
  (typeof ResultadoTesteRapido)[keyof typeof ResultadoTesteRapido];
export const RotuloResultadoTesteRapido: Record<ResultadoTesteRapido, string> = {
  REAGENTE: "Reagente",
  NAO_REAGENTE: "Não reagente",
  INCONCLUSIVO: "Inconclusivo",
};

export const DesfechoConduta = {
  VACINACAO_BCG: "VACINACAO_BCG",
  VIGILANCIA_ATIVA: "VIGILANCIA_ATIVA",
  ENCAMINHADO_TRIAGEM: "ENCAMINHADO_TRIAGEM",
  SEM_ALTERACAO: "SEM_ALTERACAO",
} as const;
export type DesfechoConduta = (typeof DesfechoConduta)[keyof typeof DesfechoConduta];
export const RotuloDesfechoConduta: Record<DesfechoConduta, string> = {
  VACINACAO_BCG: "Vacinação BCG",
  VIGILANCIA_ATIVA: "Vigilância ativa",
  ENCAMINHADO_TRIAGEM: "Encaminhado para triagem",
  SEM_ALTERACAO: "Sem alteração",
};

/* ----------------------------------------------- Farmácia protegida e reações */

export const ResultadoBetaHcg = {
  NEGATIVO: "NEGATIVO",
  POSITIVO: "POSITIVO",
  NAO_REALIZADO: "NAO_REALIZADO",
} as const;
export type ResultadoBetaHcg = (typeof ResultadoBetaHcg)[keyof typeof ResultadoBetaHcg];
export const RotuloResultadoBetaHcg: Record<ResultadoBetaHcg, string> = {
  NEGATIVO: "Negativo",
  POSITIVO: "Positivo",
  NAO_REALIZADO: "Não realizado",
};

export const TipoReacao = { TIPO_1: "TIPO_1", TIPO_2: "TIPO_2" } as const;
export type TipoReacao = (typeof TipoReacao)[keyof typeof TipoReacao];
export const RotuloTipoReacao: Record<TipoReacao, string> = {
  TIPO_1: "Tipo 1 (reação reversa)",
  TIPO_2: "Tipo 2 (eritema nodoso hansênico)",
};

export const ClassificacaoReacao = {
  TRATAMENTO_REACAO: "TRATAMENTO_REACAO",
  RECIDIVA: "RECIDIVA",
} as const;
export type ClassificacaoReacao =
  (typeof ClassificacaoReacao)[keyof typeof ClassificacaoReacao];
export const RotuloClassificacaoReacao: Record<ClassificacaoReacao, string> = {
  TRATAMENTO_REACAO: "Tratamento de reação (até 5 anos)",
  RECIDIVA: "Recidiva (após 5 anos, novo SINAN)",
};

export const Medicacao = {
  PREDNISONA: "PREDNISONA",
  TALIDOMIDA: "TALIDOMIDA",
  CLOFAZIMINA: "CLOFAZIMINA",
  OUTRA: "OUTRA",
} as const;
export type Medicacao = (typeof Medicacao)[keyof typeof Medicacao];
export const RotuloMedicacao: Record<Medicacao, string> = {
  PREDNISONA: "Prednisona",
  TALIDOMIDA: "Talidomida",
  CLOFAZIMINA: "Clofazimina",
  OUTRA: "Outra",
};

export const ResultadoBaciloscopia = {
  POSITIVA: "POSITIVA",
  NEGATIVA: "NEGATIVA",
  NAO_REALIZADA: "NAO_REALIZADA",
} as const;
export type ResultadoBaciloscopia =
  (typeof ResultadoBaciloscopia)[keyof typeof ResultadoBaciloscopia];
export const RotuloResultadoBaciloscopia: Record<ResultadoBaciloscopia, string> = {
  POSITIVA: "Positiva",
  NEGATIVA: "Negativa",
  NAO_REALIZADA: "Não realizada",
};

/* --------------------------------------------------------- Multidisciplinar */

export const Especialidade = {
  SERVICO_SOCIAL: "SERVICO_SOCIAL",
  FISIOTERAPIA: "FISIOTERAPIA",
  PSICOLOGIA: "PSICOLOGIA",
} as const;
export type Especialidade = (typeof Especialidade)[keyof typeof Especialidade];
export const RotuloEspecialidade: Record<Especialidade, string> = {
  SERVICO_SOCIAL: "Serviço Social",
  FISIOTERAPIA: "Fisioterapia",
  PSICOLOGIA: "Psicologia",
};

/* ------------------------------------------------------- Motor de alertas PQT */

/**
 * Cor do paciente no dashboard, calculada por `classificar_retorno` no backend.
 *
 * Amarelo a partir do dia 21 (retorno se aproximando, janela de busca ativa) e
 * vermelho a partir do dia 29 (faltou). **Nunca recalcule estes limiares aqui** —
 * o valor chega pronto da API.
 */
export const SituacaoAlerta = {
  EM_DIA: "EM_DIA",
  AMARELO: "AMARELO",
  VERMELHO: "VERMELHO",
} as const;
export type SituacaoAlerta = (typeof SituacaoAlerta)[keyof typeof SituacaoAlerta];
export const RotuloSituacaoAlerta: Record<SituacaoAlerta, string> = {
  EM_DIA: "Em dia",
  AMARELO: "Retorno se aproximando",
  VERMELHO: "Faltou — risco de abandono",
};

/* ------------------------------------------ Avaliação Neurológica Simplificada */

/**
 * Escala Semmes-Weinstein, do filamento mais leve ao mais pesado.
 *
 * A ordem importa: é ela que define "pior que o limiar normal" no cálculo do GIF.
 * Espelha `MONOFILAMENTOS` em `vigilancia/ans.py`.
 */
export const Monofilamento = {
  VERDE: "VERDE",
  AZUL: "AZUL",
  VIOLETA: "VIOLETA",
  VERMELHO: "VERMELHO",
  LARANJA: "LARANJA",
  ROSA: "ROSA",
  PRETO: "PRETO",
} as const;
export type Monofilamento = (typeof Monofilamento)[keyof typeof Monofilamento];

export const RotuloMonofilamento: Record<Monofilamento, string> = {
  VERDE: "Verde — 0,05 g (normal)",
  AZUL: "Azul — 0,2 g (diminuída)",
  VIOLETA: "Violeta — 2 g (proteção diminuída)",
  VERMELHO: "Vermelho — 4 g (perda da proteção)",
  LARANJA: "Laranja — 10 g (perda de discriminação)",
  ROSA: "Rosa — 300 g (perda total)",
  PRETO: "Preto — não sente nenhum filamento",
};

/** Cor de exibição de cada filamento, para o mapa de pontos. */
export const CorDoMonofilamento: Record<Monofilamento, string> = {
  VERDE: "#16a34a",
  AZUL: "#2563eb",
  VIOLETA: "#7c3aed",
  VERMELHO: "#dc2626",
  LARANJA: "#ea580c",
  ROSA: "#db2777",
  PRETO: "#0f172a",
};

export const AcuidadeVisual = {
  NORMAL: "NORMAL",
  MENOR_0_1: "MENOR_0_1",
  NAO_CONTA_DEDOS: "NAO_CONTA_DEDOS",
} as const;
export type AcuidadeVisual = (typeof AcuidadeVisual)[keyof typeof AcuidadeVisual];

export const RotuloAcuidadeVisual: Record<AcuidadeVisual, string> = {
  NORMAL: "Normal",
  MENOR_0_1: "Menor que 0,1",
  NAO_CONTA_DEDOS: "Não conta dedos a 6 m",
};

/** Escala de força muscular de 0 a 5. */
export const RotuloForcaMuscular: Record<number, string> = {
  5: "5 — força normal",
  4: "4 — vence resistência parcial",
  3: "3 — vence a gravidade",
  2: "2 — move sem vencer a gravidade",
  1: "1 — esboço de contração",
  0: "0 — paralisia",
};

/**
 * Rótulos das chaves que o backend envia em `/api/ans/estrutura/`.
 *
 * As chaves são a fonte da verdade e vêm de `vigilancia/ans.py`; aqui só damos nome
 * de gente a elas. Chave sem rótulo cai no próprio nome, então acrescentar um achado
 * no backend não quebra a tela — apenas aparece sem tradução até ser nomeada.
 */
export const RotuloItemANS: Record<string, string> = {
  // Nervos
  radial: "Radial",
  ulnar: "Ulnar",
  mediano: "Mediano",
  tibial: "Tibial posterior",
  fibular: "Fibular comum",
  // Músculos
  abdutor_minimo: "Abdutor do dedo mínimo (ulnar)",
  abdutor_polegar: "Abdutor curto do polegar (mediano)",
  extensores_punho: "Extensores do punho (radial)",
  tibial_anterior: "Tibial anterior (fibular)",
  extensor_halux: "Extensor longo do hálux",
  // Achados de inspeção
  garra: "Garra",
  reabsorcao: "Reabsorção",
  mao_caida: "Mão caída",
  pe_caido: "Pé caído",
  contratura_tornozelo: "Contratura do tornozelo",
  lesao_trofica: "Lesão trófica",
  lesao_traumatica: "Lesão traumática",
  lagoftalmo: "Lagoftalmo",
  ectropio: "Ectrópio",
  triquiase: "Triquíase",
  opacidade_corneana_central: "Opacidade corneana central",
};

export function rotuloANS(chave: string): string {
  return RotuloItemANS[chave] ?? chave;
}
