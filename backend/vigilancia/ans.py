"""Avaliação Neurológica Simplificada (ANS) e cálculo do Grau de Incapacidade Física.

Este módulo espelha o formulário oficial do Ministério da Saúde descrito em
`.context/05-ANS.md`: define a estrutura dos quatro mapas JSONB de
`AvaliacaoNeurologica`, publica essa estrutura (com os rótulos) para a tela montar o
formulário, e deriva dos mapas o GIF por lado, por segmento, o maior e a soma.

**Por que o GIF é calculado e não digitado.** O grau é a variável que sai daqui para
a notificação e para os indicadores do serviço. Se fosse um campo livre, um mapa
cheio de achados poderia conviver com um grau 0 digitado por engano, e ninguém
perceberia a divergência. Calculando, os dois nunca se separam.

**`None` não é zero.** Lado sem nenhum dado registrado devolve `None`
("não avaliado"). Zero é a afirmação clínica de que não há incapacidade — afirmá-la
sobre uma ficha em branco seria produzir um falso negativo.
"""

from __future__ import annotations

from typing import Any, Final, NamedTuple

# --------------------------------------------------------------------------
# Estrutura do formulário
# --------------------------------------------------------------------------

#: Lados, na grafia de cada segmento (mão é feminino).
LADOS_FACE: Final = ("direito", "esquerdo")
LADOS_MAO: Final = ("direita", "esquerda")
LADOS_PE: Final = ("direito", "esquerdo")

#: Nariz — registro clínico, não entra no GIF.
ITENS_NARIZ: Final = (
    ("ressecamento", "Ressecamento"),
    ("ferida", "Ferida"),
    ("perfuracao_septo", "Perfuração de septo"),
)

#: Achados do olho que, sem deformidade visível, caracterizam grau 1.
ACHADOS_OLHO_GRAU_1: Final = (
    ("diminuicao_sensibilidade_cornea", "Diminuição da sensibilidade da córnea"),
    ("diminuicao_forca_palpebras", "Diminuição da força muscular das pálpebras superiores"),
)

#: Deformidades visíveis do olho — grau 2, incluindo o lagoftalmo.
ACHADOS_OLHO_GRAU_2: Final = (
    ("lagoftalmo", "Lagoftalmo"),
    ("triquiase", "Triquíase"),
    ("ectropio", "Ectrópio"),
    ("opacidade_corneana", "Opacidade corneana"),
)

#: Acuidade visual (decimal, optotipos "E" a 3 m) abaixo da qual há grau 2.
ACUIDADE_GRAU_2: Final = 0.1

#: Nervos palpados, por membro. Cada um é avaliado dos dois lados.
NERVOS_MEMBROS_SUPERIORES: Final = (
    ("radial", "Radial"),
    ("ulnar", "Ulnar"),
    ("mediano", "Mediano"),
)
NERVOS_MEMBROS_INFERIORES: Final = (("fibular", "Fibular"), ("tibial", "Tibial"))

#: Legenda da palpação. Combináveis; nenhuma marcada = Normal (N).
ALTERACOES_NERVO: Final = (
    ("espessado", "E", "Espessado"),
    ("dor", "D", "Dor"),
    ("choque", "C", "Choque"),
)

#: Ações testadas na força motora: chave, rótulo do formulário, nervo.
ACOES_MAO: Final = (
    ("extensao_punho", "Elevar o punho / extensão do punho", "radial"),
    ("abducao_quinto_dedo", "Abrir o dedo mínimo / abdução do 5º dedo", "ulnar"),
    ("abducao_polegar", "Elevar o polegar / abdução do polegar", "mediano"),
)
ACOES_PE: Final = (
    ("extensao_halux", "Elevar o hálux / extensão do hálux", "fibular"),
    ("dorsiflexao_pe", "Elevar o pé / dorsiflexão do pé", "fibular"),
)

#: Escala de força do formulário. Abaixo de `FORCA_NORMAL` há déficit (grau 1).
ESCALA_FORCA: Final = (
    (5, "Forte"),
    (4, "Resistência parcial"),
    (3, "Movimento completo"),
    (2, "Movimento parcial"),
    (1, "Contração"),
    (0, "Paralisado"),
)
FORCA_NORMAL: Final = 5

#: Deficiências visíveis sem símbolo no desenho — grau 2.
ACHADOS_MAO: Final = (("mao_caida", "Mão caída"), ("atrofia_muscular", "Atrofia muscular"))
ACHADOS_PE: Final = (("pe_caido", "Pé caído"), ("atrofia_muscular", "Atrofia muscular"))


class PontoSensitivo(NamedTuple):
    """Ponto de teste do desenho oficial (`.context/images/`).

    `x`/`y` vão de 0 a 1 sobre o desenho do lado **direito** — viewBox 100×120 do
    `MapaSensitivo.tsx`; o esquerdo é o espelho (x → 1 − x). `dorsal` marca o ponto
    que fica fora da palma/planta no formulário.
    """

    chave: str
    rotulo: str
    nervo: str
    x: float
    y: float
    dorsal: bool = False


#: Mão: palma vista de frente, dedos para baixo, polegar à esquerda (lado D).
PONTOS_MAO: Final = (
    PontoSensitivo("polpa_polegar", "Polpa do polegar", "mediano", 0.14, 0.45),
    PontoSensitivo("base_indicador", "Base do indicador", "mediano", 0.345, 0.55),
    PontoSensitivo("polpa_indicador", "Polpa do indicador", "mediano", 0.345, 0.817),
    PontoSensitivo("hipotenar", "Região hipotênar", "ulnar", 0.68, 0.25),
    PontoSensitivo("base_minimo", "Base do dedo mínimo", "ulnar", 0.715, 0.533),
    PontoSensitivo("polpa_minimo", "Polpa do dedo mínimo", "ulnar", 0.715, 0.717),
    PontoSensitivo(
        "dorsal_radial", "Dorso entre polegar e indicador", "radial", 0.20, 0.617, dorsal=True
    ),
)

#: Pé: planta vista de frente, dedos para cima, hálux à direita (lado D).
PONTOS_PE: Final = (
    PontoSensitivo("halux", "Polpa do hálux", "tibial", 0.72, 0.117),
    PontoSensitivo("terceiro_dedo", "Polpa do 3º dedo", "tibial", 0.46, 0.108),
    PontoSensitivo("quinto_dedo", "Polpa do 5º dedo", "tibial", 0.27, 0.208),
    PontoSensitivo("cabeca_1_metatarso", "Cabeça do 1º metatarso", "tibial", 0.68, 0.30),
    PontoSensitivo("cabeca_3_metatarso", "Cabeça do 3º metatarso", "tibial", 0.50, 0.283),
    PontoSensitivo("cabeca_5_metatarso", "Cabeça do 5º metatarso", "tibial", 0.30, 0.367),
    PontoSensitivo("mediope_medial", "Médio-pé medial", "tibial", 0.58, 0.633),
    PontoSensitivo("mediope_lateral", "Médio-pé lateral", "tibial", 0.37, 0.667),
    PontoSensitivo("calcanhar", "Calcanhar", "tibial", 0.51, 0.90),
    PontoSensitivo(
        "dorsal_fibular", "Dorso entre hálux e 2º artelho", "fibular", 0.91, 0.20, dorsal=True
    ),
)

#: Escala Semmes-Weinstein, do mais leve ao mais pesado. A ordem define "pior".
MONOFILAMENTOS: Final = (
    ("VERDE", "0,05 g"),
    ("AZUL", "0,2 g"),
    ("VIOLETA", "2 g"),
    ("VERMELHO", "4 g"),
    ("LARANJA", "10 g"),
    ("ROSA", "300 g"),
    ("PRETO", "Não sentiu 300 g"),
)
_ORDEM_MONOFILAMENTO: Final = {cor: i for i, (cor, _) in enumerate(MONOFILAMENTOS)}

#: Filamento mais pesado ainda considerado normal, nas mãos e nos pés: quem sente o
#: 2 g tem sensibilidade preservada (legenda oficial do grau 0).
LIMIAR_NORMAL: Final = "VIOLETA"

#: Símbolos anotados sobre o desenho da mão ou do pé: chave, símbolo, rótulo.
ANOTACOES: Final = (
    ("GARRA_MOVEL", "M", "Garra móvel"),
    ("GARRA_RIGIDA", "R", "Garra rígida"),
    ("REABSORCAO", "△", "Reabsorção"),
    ("LESAO_TROFICA", "✱", "Lesão trófica"),
    ("LESAO_TRAUMATICA", "✕", "Lesão traumática"),
)
#: Deficiências visíveis que dão grau 2 por si.
ANOTACOES_GRAU_2: Final = frozenset({"GARRA_MOVEL", "GARRA_RIGIDA", "REABSORCAO"})
#: Lesões: só contam em área com sensibilidade alterada (não sente o 2 g). Como o
#: ponto do desenho não é o mesmo lugar da lesão, a regra olha a mão/pé inteiro.
ANOTACOES_LESAO: Final = frozenset({"LESAO_TROFICA", "LESAO_TRAUMATICA"})


#: Legenda oficial do formulário (seção 7 de `.context/05-ANS.md`), publicada para a
#: tela exibir. É texto de consulta: quem decide o grau é `calcular_gif`.
CRITERIOS_GIF: Final = (
    {
        "grau": 0,
        "olhos": (
            "Força muscular das pálpebras preservada: oclui com força, com pregas "
            "palpebrais simétricas e grande resistência à abertura forçada pelo examinador. "
            "E sensibilidade da córnea preservada. E acuidade visual ≥ 0,1 (tabela "
            "logarítmica) ou conta dedos a 6 metros."
        ),
        "maos": (
            "Força muscular das mãos preservada. E sensibilidade palmar preservada: "
            "sente o monofilamento 2 g (violeta)."
        ),
        "pes": (
            "Força muscular dos pés preservada. E sensibilidade plantar preservada: "
            "sente o monofilamento 2 g (violeta)."
        ),
    },
    {
        "grau": 1,
        "olhos": (
            "Diminuição da força muscular das pálpebras sem deficiências visíveis: "
            "resistência mínima à abertura forçada. E/OU diminuição ou perda da "
            "sensibilidade da córnea: resposta demorada ou ausente ao toque do fio dental, "
            "ou diminuição/ausência do piscar."
        ),
        "maos": (
            "Diminuição da força muscular da(s) mão(s) sem deficiências visíveis. E/OU "
            "alteração da sensibilidade palmar: não sente o monofilamento 2 g (violeta)."
        ),
        "pes": (
            "Diminuição da força muscular do(s) pé(s) sem deficiências visíveis. E/OU "
            "alteração da sensibilidade plantar: não sente o monofilamento 2 g (violeta)."
        ),
    },
    {
        "grau": 2,
        "olhos": (
            "Deficiência(s) visível(eis) causada(s) pela hanseníase: lagoftalmo, ectrópio, "
            "triquíase, opacidade corneana. E/OU acuidade visual < 0,1 (tabela "
            "logarítmica) ou não conta dedos a 6 metros, excluídas outras causas."
        ),
        "maos": (
            "Deficiência(s) visível(eis) causada(s) pela hanseníase: garras, reabsorção, "
            "atrofia muscular, mão caída, lesões tróficas*, lesões traumáticas*."
        ),
        "pes": (
            "Deficiência(s) visível(eis) causada(s) pela hanseníase: garras, reabsorção, "
            "atrofia muscular, pé caído, lesões tróficas*, lesões traumáticas*."
        ),
    },
)
NOTAS_GIF: Final = (
    "O círculo fora da palma da mão indica a avaliação da região dorsal entre o polegar "
    "e o indicador, inervada pelo radial.",
    "O círculo fora da planta do pé indica a avaliação da região dorsal entre o hálux e "
    "o 2º artelho, inervada pelo fibular.",
    "Atenção: as deficiências de grau 1 e/ou 2 só são atribuídas à hanseníase quando "
    "excluídas outras causas.",
    "* Lesões: considerar lesões em áreas com alteração de sensibilidade (não sente 2 g).",
)


def comparar_soma(atual: int | None, anterior: int | None) -> str | None:
    """Evolução da soma a+b+c+d+e+f em relação à avaliação anterior.

    `None` quando falta uma das somas: comparar com uma soma incompleta diria
    "melhorou" só porque um lado deixou de ser avaliado.
    """
    if atual is None or anterior is None:
        return None
    if atual > anterior:
        return "PIOROU"
    if atual < anterior:
        return "MELHOROU"
    return "IGUAL"


class GrausIncapacidade(NamedTuple):
    """Resultado do cálculo. `None` significa "não avaliado"."""

    olho_direito: int | None
    olho_esquerdo: int | None
    mao_direita: int | None
    mao_esquerda: int | None
    pe_direito: int | None
    pe_esquerdo: int | None
    olhos: int | None
    maos: int | None
    pes: int | None
    maior: int | None
    #: Soma dos seis lados (a+b+c+d+e+f), de 0 a 12. `None` se algum lado não foi
    #: avaliado: uma soma parcial pareceria uma incapacidade menor do que a real.
    soma: int | None


# --------------------------------------------------------------------------
# Leitura defensiva dos mapas
# --------------------------------------------------------------------------


def _dicionario(origem: Any, chave: str) -> dict[str, Any]:
    """Lê uma sub-árvore do JSON tolerando ausência ou tipo inesperado.

    O mapa vem do cliente e pode chegar parcial: um formulário salvo no meio do
    preenchimento não pode derrubar o cálculo.
    """
    if not isinstance(origem, dict):
        return {}
    valor = origem.get(chave)
    return valor if isinstance(valor, dict) else {}


def _lista(origem: dict[str, Any], chave: str) -> list[Any]:
    valor = origem.get(chave)
    return valor if isinstance(valor, list) else []


def _numero(valor: Any) -> float | None:
    """Número de verdade. `True` é `int` em Python, mas não é uma medida."""
    if isinstance(valor, bool) or not isinstance(valor, int | float):
        return None
    return float(valor)


def _algum(origem: dict[str, Any], itens: tuple[tuple[str, ...], ...]) -> bool:
    """Algum dos itens marcado? Só o booleano `True` marca — `"sim"` não conta."""
    return any(origem.get(item[0]) is True for item in itens)


def _sensibilidade_alterada(pontos: dict[str, Any]) -> bool:
    """Algum ponto exigiu filamento mais pesado que o 2 g (não sente o violeta)."""
    corte = _ORDEM_MONOFILAMENTO[LIMIAR_NORMAL]
    return any(
        isinstance(valor, str) and _ORDEM_MONOFILAMENTO.get(valor, -1) > corte
        for valor in pontos.values()
    )


def _forca_reduzida(forcas: dict[str, Any]) -> bool:
    return any((n := _numero(valor)) is not None and n < FORCA_NORMAL for valor in forcas.values())


# --------------------------------------------------------------------------
# Grau por lado
# --------------------------------------------------------------------------


def _grau_de_um_olho(olho: dict[str, Any]) -> int | None:
    if not olho:
        return None
    fenda = _numero(olho.get("fenda_mm"))
    fenda_sem_forca = _numero(olho.get("fenda_sem_forca_mm"))
    acuidade = _numero(olho.get("acuidade_visual"))
    if (
        _algum(olho, ACHADOS_OLHO_GRAU_2)
        or (fenda is not None and fenda > 0)  # lagoftalmo
        or (fenda_sem_forca is not None and fenda_sem_forca > 0)
        or (acuidade is not None and acuidade < ACUIDADE_GRAU_2)
    ):
        return 2
    if _algum(olho, ACHADOS_OLHO_GRAU_1):
        return 1
    return 0


def _grau_de_um_membro(
    motor: dict[str, Any],
    sensibilidade: dict[str, Any],
    achados_grau_2: tuple[tuple[str, str], ...],
) -> int | None:
    """Grau de uma mão ou de um pé."""
    forca = _dicionario(motor, "forca")
    achados = _dicionario(motor, "achados")
    pontos = _dicionario(sensibilidade, "pontos")
    tipos = {a.get("tipo") for a in _lista(sensibilidade, "anotacoes") if isinstance(a, dict)}
    if not forca and not achados and not pontos and not tipos:
        return None

    sensibilidade_alterada = _sensibilidade_alterada(pontos)
    if (
        _algum(achados, achados_grau_2)
        or tipos & ANOTACOES_GRAU_2
        or (sensibilidade_alterada and tipos & ANOTACOES_LESAO)
    ):
        return 2
    if _forca_reduzida(forca) or sensibilidade_alterada:
        return 1
    return 0


def _pior(graus: list[int | None]) -> int | None:
    """Maior grau entre os avaliados. `None` se nenhum foi avaliado."""
    avaliados = [g for g in graus if g is not None]
    return max(avaliados) if avaliados else None


# --------------------------------------------------------------------------
# Cálculo
# --------------------------------------------------------------------------


def calcular_gif(
    mapa_rosto_olhos: Any,
    mapa_forca_motora: Any,
    mapa_sensibilidade_monofilamentos: Any,
) -> GrausIncapacidade:
    """Deriva o GIF dos mapas da ANS.

    Cada lado recebe 0, 1 ou 2; o segmento fica com o pior dos dois lados e o grau
    final é o maior entre olhos, mãos e pés.
    """
    olhos = _dicionario(mapa_rosto_olhos, "olhos")
    olho_d, olho_e = (_grau_de_um_olho(_dicionario(olhos, lado)) for lado in LADOS_FACE)

    motor_maos = _dicionario(mapa_forca_motora, "maos")
    sens_maos = _dicionario(mapa_sensibilidade_monofilamentos, "maos")
    mao_d, mao_e = (
        _grau_de_um_membro(_dicionario(motor_maos, lado), _dicionario(sens_maos, lado), ACHADOS_MAO)
        for lado in LADOS_MAO
    )

    motor_pes = _dicionario(mapa_forca_motora, "pes")
    sens_pes = _dicionario(mapa_sensibilidade_monofilamentos, "pes")
    pe_d, pe_e = (
        _grau_de_um_membro(_dicionario(motor_pes, lado), _dicionario(sens_pes, lado), ACHADOS_PE)
        for lado in LADOS_PE
    )

    lados = [olho_d, olho_e, mao_d, mao_e, pe_d, pe_e]
    olhos_g, maos_g, pes_g = _pior([olho_d, olho_e]), _pior([mao_d, mao_e]), _pior([pe_d, pe_e])
    soma = None if any(g is None for g in lados) else sum(g for g in lados if g is not None)
    return GrausIncapacidade(
        olho_d,
        olho_e,
        mao_d,
        mao_e,
        pe_d,
        pe_e,
        olhos_g,
        maos_g,
        pes_g,
        _pior([olhos_g, maos_g, pes_g]),
        soma,
    )


# --------------------------------------------------------------------------
# Contrato com a tela
# --------------------------------------------------------------------------


def ficha_em_branco() -> dict[str, Any]:
    """Estrutura completa da ANS, sem nenhum achado.

    Serve de contrato: o frontend monta o formulário a partir do mesmo desenho que o
    cálculo espera encontrar, em vez de as duas pontas combinarem por acaso. Força
    vem como normal (5) e cada ponto de monofilamento como `None` (não testado).
    """
    nariz = dict.fromkeys((c for c, _ in ITENS_NARIZ), False)
    olho: dict[str, Any] = {
        **dict.fromkeys((c for c, _ in ACHADOS_OLHO_GRAU_1), False),
        **dict.fromkeys((c for c, _ in ACHADOS_OLHO_GRAU_2), False),
        "fenda_sem_forca_mm": None,
        "fenda_mm": None,
        "acuidade_visual": None,
    }
    sem_alteracao = dict.fromkeys((c for c, _, _ in ALTERACOES_NERVO), False)

    def nervos(lista: tuple[tuple[str, str], ...]) -> dict[str, Any]:
        return {n: {lado: dict(sem_alteracao) for lado in LADOS_FACE} for n, _ in lista}

    def motor(
        acoes: tuple[tuple[str, str, str], ...], achados: tuple[tuple[str, str], ...]
    ) -> dict[str, Any]:
        return {
            "forca": dict.fromkeys((c for c, _, _ in acoes), FORCA_NORMAL),
            "achados": dict.fromkeys((c for c, _ in achados), False),
        }

    def sensibilidade(pontos: tuple[PontoSensitivo, ...]) -> dict[str, Any]:
        return {"pontos": dict.fromkeys(p.chave for p in pontos), "anotacoes": []}

    return {
        "mapa_rosto_olhos": {
            "nariz": {"queixas": "", **{lado: dict(nariz) for lado in LADOS_FACE}},
            "olhos": {"queixas": "", **{lado: dict(olho) for lado in LADOS_FACE}},
        },
        "mapa_palpacao_nervos": {
            "membros_superiores": nervos(NERVOS_MEMBROS_SUPERIORES),
            "membros_inferiores": nervos(NERVOS_MEMBROS_INFERIORES),
        },
        "mapa_forca_motora": {
            "maos": {"queixas": "", **{lado: motor(ACOES_MAO, ACHADOS_MAO) for lado in LADOS_MAO}},
            "pes": {"queixas": "", **{lado: motor(ACOES_PE, ACHADOS_PE) for lado in LADOS_PE}},
        },
        "mapa_sensibilidade_monofilamentos": {
            "maos": {lado: sensibilidade(PONTOS_MAO) for lado in LADOS_MAO},
            "pes": {lado: sensibilidade(PONTOS_PE) for lado in LADOS_PE},
        },
    }


def _itens(lista: tuple[tuple[str, str], ...]) -> list[dict[str, str]]:
    return [{"chave": chave, "rotulo": rotulo} for chave, rotulo in lista]


def estrutura() -> dict[str, Any]:
    """Desenho do formulário, com rótulos, publicado em `GET /api/ans/estrutura/`."""
    return {
        "itens_nariz": _itens(ITENS_NARIZ),
        "achados_olho_grau_1": _itens(ACHADOS_OLHO_GRAU_1),
        "achados_olho_grau_2": _itens(ACHADOS_OLHO_GRAU_2),
        "acuidade_grau_2": ACUIDADE_GRAU_2,
        "nervos_membros_superiores": _itens(NERVOS_MEMBROS_SUPERIORES),
        "nervos_membros_inferiores": _itens(NERVOS_MEMBROS_INFERIORES),
        "alteracoes_nervo": [
            {"chave": chave, "sigla": sigla, "rotulo": rotulo}
            for chave, sigla, rotulo in ALTERACOES_NERVO
        ],
        "acoes_mao": [{"chave": c, "rotulo": r, "nervo": n} for c, r, n in ACOES_MAO],
        "acoes_pe": [{"chave": c, "rotulo": r, "nervo": n} for c, r, n in ACOES_PE],
        "escala_forca": [{"valor": v, "rotulo": r} for v, r in ESCALA_FORCA],
        "forca_normal": FORCA_NORMAL,
        "achados_mao": _itens(ACHADOS_MAO),
        "achados_pe": _itens(ACHADOS_PE),
        "pontos_mao": [p._asdict() for p in PONTOS_MAO],
        "pontos_pe": [p._asdict() for p in PONTOS_PE],
        "monofilamentos": [{"chave": c, "rotulo": r} for c, r in MONOFILAMENTOS],
        "limiar_normal": LIMIAR_NORMAL,
        "anotacoes": [
            {"chave": c, "simbolo": s, "rotulo": r, "grau_2_direto": c in ANOTACOES_GRAU_2}
            for c, s, r in ANOTACOES
        ],
        "criterios_gif": {"graus": list(CRITERIOS_GIF), "notas": list(NOTAS_GIF)},
        "ficha_em_branco": ficha_em_branco(),
    }
