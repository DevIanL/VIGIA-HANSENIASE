"""Fichas das especialidades que dividem o prontuário unificado.

Cada especialidade preenche um recorte próprio, guardado em `dados_atendimento`
(JSONB). Os campos variam demais entre elas — renda per capita no Serviço Social,
adaptações ortopédicas na Fisioterapia — para caberem numa tabela relacional comum
sem virar dezenas de colunas quase sempre vazias (ADR 02).

**O desenho de cada ficha mora aqui, não na tela.** O frontend monta o formulário a
partir de `GET /api/multidisciplinar/estrutura/`, pelo mesmo motivo da ANS: duas
listas mantidas à mão em linguagens diferentes divergem em silêncio.

Cada campo se descreve por um `tipo`, que diz ao frontend qual controle desenhar.
Acrescentar um campo aqui o faz aparecer na tela sem tocar em TypeScript.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any, Final

#: Campo calculado pelo backend. A tela mostra, mas não deixa digitar.
TIPO_CALCULADO: Final = "calculado"

FICHA_SERVICO_SOCIAL: Final[list[dict[str, Any]]] = [
    {"chave": "nis", "rotulo": "NIS", "tipo": "texto"},
    {"chave": "cadastro_unico", "rotulo": "Inscrito no CadÚnico", "tipo": "booleano"},
    {"chave": "bolsa_familia", "rotulo": "Recebe Bolsa Família", "tipo": "booleano"},
    {"chave": "bpc", "rotulo": "Recebe BPC", "tipo": "booleano"},
    {
        "chave": "renda_familiar_total",
        "rotulo": "Renda familiar total (R$)",
        "tipo": "numero",
        "passo": "0.01",
    },
    {
        "chave": "pessoas_no_domicilio",
        "rotulo": "Pessoas no domicílio",
        "tipo": "inteiro",
        "minimo": 1,
    },
    {
        "chave": "renda_per_capita",
        "rotulo": "Renda per capita (R$)",
        "tipo": TIPO_CALCULADO,
        "dica": "Renda familiar dividida pelo número de pessoas no domicílio.",
    },
    {
        "chave": "situacao_moradia",
        "rotulo": "Situação da moradia",
        "tipo": "opcao",
        "opcoes": [
            {"valor": "PROPRIA", "rotulo": "Própria"},
            {"valor": "ALUGADA", "rotulo": "Alugada"},
            {"valor": "CEDIDA", "rotulo": "Cedida"},
            {"valor": "SITUACAO_DE_RUA", "rotulo": "Situação de rua"},
            {"valor": "NAO_INFORMADO", "rotulo": "Não informado"},
        ],
    },
    {
        "chave": "inseguranca_alimentar",
        "rotulo": "Relata insegurança alimentar",
        "tipo": "booleano",
    },
]

FICHA_FISIOTERAPIA: Final[list[dict[str, Any]]] = [
    {"chave": "queixa_principal", "rotulo": "Queixa principal", "tipo": "texto"},
    {"chave": "reabilitacao_maos", "rotulo": "Reabilitação de mãos", "tipo": "booleano"},
    {"chave": "reabilitacao_pes", "rotulo": "Reabilitação de pés", "tipo": "booleano"},
    {"chave": "reabilitacao_olhos", "rotulo": "Reabilitação de olhos", "tipo": "booleano"},
    {
        "chave": "autocuidado_orientado",
        "rotulo": "Autocuidado orientado ao paciente",
        "tipo": "booleano",
    },
    {"chave": "exercicios_prescritos", "rotulo": "Exercícios prescritos", "tipo": "booleano"},
    {
        "chave": "frequencia_semanal",
        "rotulo": "Frequência semanal das sessões",
        "tipo": "inteiro",
        "minimo": 0,
    },
    {"chave": "palmilha", "rotulo": "Palmilha entregue", "tipo": "booleano"},
    {"chave": "calcado_adaptado", "rotulo": "Calçado adaptado entregue", "tipo": "booleano"},
    {"chave": "orteses", "rotulo": "Órtese entregue", "tipo": "booleano"},
]

FICHA_PSICOLOGIA: Final[list[dict[str, Any]]] = [
    {"chave": "queixa_principal", "rotulo": "Queixa principal", "tipo": "texto"},
    {
        "chave": "sofrimento_por_estigma",
        "rotulo": "Relata sofrimento ligado ao estigma da doença",
        "tipo": "booleano",
    },
    {"chave": "apoio_familiar", "rotulo": "Conta com apoio familiar", "tipo": "booleano"},
    {
        "chave": "acompanhamento_continuado",
        "rotulo": "Entrou em acompanhamento continuado",
        "tipo": "booleano",
    },
    {
        "chave": "encaminhado_caps",
        "rotulo": "Encaminhado ao CAPS",
        "tipo": "booleano",
    },
]

FICHAS: Final[dict[str, list[dict[str, Any]]]] = {
    "SERVICO_SOCIAL": FICHA_SERVICO_SOCIAL,
    "FISIOTERAPIA": FICHA_FISIOTERAPIA,
    "PSICOLOGIA": FICHA_PSICOLOGIA,
    "AVALIACAO_MEDICA": [
        {"chave": "queixa_principal", "rotulo": "Queixa principal", "tipo": "texto"},
        {"chave": "avaliacao", "rotulo": "Avaliação médica", "tipo": "texto"},
        {"chave": "conduta", "rotulo": "Conduta", "tipo": "texto"},
    ],
    "TECNICO_ENFERMAGEM": [
        {
            "chave": "pressao_sistolica",
            "rotulo": "Pressão arterial sistólica (mmHg)",
            "tipo": "inteiro",
            "minimo": 1,
        },
        {
            "chave": "pressao_diastolica",
            "rotulo": "Pressão arterial diastólica (mmHg)",
            "tipo": "inteiro",
            "minimo": 1,
        },
        {"chave": "peso", "rotulo": "Peso (kg)", "tipo": "numero", "minimo": 0, "passo": "0.01"},
        {
            "chave": "glicemia_capilar",
            "rotulo": "Glicemia capilar (mg/dL)",
            "tipo": "inteiro",
            "minimo": 0,
        },
    ],
}


def ficha_em_branco(especialidade: str) -> dict[str, Any]:
    """Ficha da especialidade com todos os campos zerados."""
    vazio: dict[str, Any] = {}
    for campo in FICHAS.get(especialidade, []):
        tipo = campo["tipo"]
        if tipo == "booleano":
            vazio[campo["chave"]] = False
        elif tipo in {"numero", "inteiro", TIPO_CALCULADO}:
            vazio[campo["chave"]] = None
        elif tipo == "opcao":
            vazio[campo["chave"]] = campo["opcoes"][-1]["valor"]
        else:
            vazio[campo["chave"]] = ""
    return vazio


def _decimal(valor: Any) -> Decimal | None:
    """Converte para Decimal tolerando string, None e lixo do cliente."""
    if valor is None or valor == "":
        return None
    try:
        return Decimal(str(valor))
    except (InvalidOperation, ValueError):
        return None


def calcular_derivados(especialidade: str, dados: Any) -> dict[str, Any]:
    """Recalcula os campos derivados da ficha antes de gravar.

    Hoje só o Serviço Social tem um: a renda per capita, que é o número usado para
    avaliar acesso a benefício. Calcular no backend, e não deixar digitado, é o que
    impede o valor gravado de contradizer a renda e o tamanho do domicílio que estão
    ao lado dele na mesma ficha.
    """
    if not isinstance(dados, dict):
        return {}
    resultado = dict(dados)

    if especialidade == "SERVICO_SOCIAL":
        renda = _decimal(resultado.get("renda_familiar_total"))
        pessoas = resultado.get("pessoas_no_domicilio")
        if renda is not None and isinstance(pessoas, int) and pessoas > 0:
            resultado["renda_per_capita"] = float(
                (renda / Decimal(pessoas)).quantize(Decimal("0.01"))
            )
        else:
            resultado["renda_per_capita"] = None

    return resultado
