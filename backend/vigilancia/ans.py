"""Avaliação Neurológica Simplificada (ANS) e cálculo do Grau de Incapacidade Física.

Este módulo define a estrutura dos quatro mapas JSONB de `AvaliacaoNeurologica` e
deriva deles o GIF, pelos critérios do Ministério da Saúde confirmados com a equipe.

**Por que o GIF é calculado e não digitado.** O grau é a variável que sai daqui para
a notificação e para os indicadores do serviço. Se fosse um campo livre, um mapa
cheio de achados poderia conviver com um grau 0 digitado por engano, e ninguém
perceberia a divergência. Calculando, os dois nunca se separam.

**`None` não é zero.** Segmento sem nenhum dado registrado devolve `None`
("não avaliado"). Zero é a afirmação clínica de que não há incapacidade — afirmá-la
sobre uma ficha em branco seria produzir um falso negativo.
"""

from __future__ import annotations

from typing import Any, Final, NamedTuple

# --------------------------------------------------------------------------
# Estrutura dos mapas
# --------------------------------------------------------------------------

#: Nervos palpados, conforme o minimundo. Cada um é avaliado dos dois lados.
NERVOS: Final = ("radial", "ulnar", "mediano", "tibial", "fibular")

#: Músculos testados na escala de força de 0 a 5.
MUSCULOS_MAO: Final = ("abdutor_minimo", "abdutor_polegar", "extensores_punho")
MUSCULOS_PE: Final = ("tibial_anterior", "extensor_halux")

#: Malha de monofilamentos do formulário oficial.
PONTOS_MAO: Final = tuple(f"p{i}" for i in range(1, 12))  # 11 pontos
PONTOS_PE: Final = tuple(f"p{i}" for i in range(1, 8))  # 7 pontos

#: Escala Semmes-Weinstein, do mais leve ao mais pesado.
MONOFILAMENTOS: Final = (
    "VERDE",  # 0,05 g — sensibilidade normal
    "AZUL",  # 0,2 g  — sensibilidade diminuída
    "VIOLETA",  # 2 g    — sensibilidade protetora diminuída
    "VERMELHO",  # 4 g    — perda da sensibilidade protetora
    "LARANJA",  # 10 g   — perda de proteção e discriminação
    "ROSA",  # 300 g  — perda de toda sensibilidade
    "PRETO",  # não sente nenhum filamento
)

#: Filamento mais pesado ainda considerado normal em cada segmento.
#:
#: A mão discrimina toque mais fino que o pé, então o limiar é diferente: na mão,
#: sentir apenas o azul já indica diminuição; no pé, o azul ainda é normal.
#: **Confirmar com a equipe** — é o único ponto que a tabela de critérios do MS não
#: fixa numericamente.
LIMIAR_NORMAL_MAO: Final = "VERDE"
LIMIAR_NORMAL_PE: Final = "AZUL"

#: Achados de inspeção que caracterizam grau 2 em cada segmento.
ACHADOS_GRAU_2_MAO: Final = (
    "garra",
    "reabsorcao",
    "mao_caida",
    "lesao_trofica",
    "lesao_traumatica",
)
ACHADOS_GRAU_2_PE: Final = (
    "garra",
    "reabsorcao",
    "pe_caido",
    "contratura_tornozelo",
    "lesao_trofica",
    "lesao_traumatica",
)
ACHADOS_GRAU_2_OLHO: Final = (
    "lagoftalmo",
    "ectropio",
    "triquiase",
    "opacidade_corneana_central",
)

#: Acuidade visual que, por si só, caracteriza grau 2.
ACUIDADE_GRAU_2: Final = frozenset({"MENOR_0_1", "NAO_CONTA_DEDOS"})

#: Força muscular máxima. Abaixo disso há déficit.
FORCA_NORMAL: Final = 5


class GrausIncapacidade(NamedTuple):
    """Resultado do cálculo. `None` em um segmento significa "não avaliado"."""

    olhos: int | None
    maos: int | None
    pes: int | None
    maior: int | None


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


def _sensibilidade_alterada(pontos: dict[str, Any], limiar: str) -> bool:
    """Indica se algum ponto exigiu filamento mais pesado que o limiar normal."""
    corte = MONOFILAMENTOS.index(limiar)
    return any(
        isinstance(valor, str) and valor in MONOFILAMENTOS
        and MONOFILAMENTOS.index(valor) > corte
        for valor in pontos.values()
    )


def _forca_reduzida(forcas: dict[str, Any]) -> bool:
    return any(isinstance(v, int) and v < FORCA_NORMAL for v in forcas.values())


def _algum_achado(achados: dict[str, Any], nomes: tuple[str, ...]) -> bool:
    return any(achados.get(nome) is True for nome in nomes)


# --------------------------------------------------------------------------
# Grau por segmento
# --------------------------------------------------------------------------


def _grau_de_um_olho(olho: dict[str, Any]) -> int | None:
    if not olho:
        return None
    if _algum_achado(olho, ACHADOS_GRAU_2_OLHO):
        return 2
    if olho.get("acuidade_visual") in ACUIDADE_GRAU_2:
        return 2
    forca = olho.get("forca_palpebral")
    if isinstance(forca, int) and forca < FORCA_NORMAL:
        return 1
    return 0


def _grau_de_uma_mao(
    forca: dict[str, Any], achados: dict[str, Any], pontos: dict[str, Any]
) -> int | None:
    if not forca and not achados and not pontos:
        return None
    if _algum_achado(achados, ACHADOS_GRAU_2_MAO):
        return 2
    if _forca_reduzida(forca) or _sensibilidade_alterada(pontos, LIMIAR_NORMAL_MAO):
        return 1
    return 0


def _grau_de_um_pe(
    forca: dict[str, Any], achados: dict[str, Any], pontos: dict[str, Any]
) -> int | None:
    if not forca and not achados and not pontos:
        return None
    if _algum_achado(achados, ACHADOS_GRAU_2_PE):
        return 2
    if _forca_reduzida(forca) or _sensibilidade_alterada(pontos, LIMIAR_NORMAL_PE):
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

    Cada segmento é avaliado dos dois lados e fica com o pior; o grau final é o
    maior entre olhos, mãos e pés.
    """
    olhos = _pior(
        [
            _grau_de_um_olho(_dicionario(mapa_rosto_olhos, lado))
            for lado in ("direito", "esquerdo")
        ]
    )

    maos_forca = _dicionario(mapa_forca_motora, "maos")
    maos_sens = _dicionario(mapa_sensibilidade_monofilamentos, "maos")
    maos = _pior(
        [
            _grau_de_uma_mao(
                _dicionario(_dicionario(maos_forca, lado), "forca"),
                _dicionario(_dicionario(maos_forca, lado), "achados"),
                _dicionario(maos_sens, lado),
            )
            for lado in ("direita", "esquerda")
        ]
    )

    pes_forca = _dicionario(mapa_forca_motora, "pes")
    pes_sens = _dicionario(mapa_sensibilidade_monofilamentos, "pes")
    pes = _pior(
        [
            _grau_de_um_pe(
                _dicionario(_dicionario(pes_forca, lado), "forca"),
                _dicionario(_dicionario(pes_forca, lado), "achados"),
                _dicionario(pes_sens, lado),
            )
            for lado in ("direito", "esquerdo")
        ]
    )

    return GrausIncapacidade(olhos, maos, pes, _pior([olhos, maos, pes]))


def ficha_em_branco() -> dict[str, Any]:
    """Estrutura completa da ANS com todos os campos zerados.

    Serve de contrato: o frontend monta o formulário a partir do mesmo desenho que o
    cálculo espera encontrar, em vez de as duas pontas combinarem por acaso.
    """
    olho = {
        **dict.fromkeys(ACHADOS_GRAU_2_OLHO, False),
        "acuidade_visual": "NORMAL",
        "forca_palpebral": FORCA_NORMAL,
    }
    return {
        "mapa_rosto_olhos": {"direito": dict(olho), "esquerdo": dict(olho)},
        "mapa_palpacao_nervos": {
            nervo: {
                lado: {"espessamento": False, "dor": False}
                for lado in ("direito", "esquerdo")
            }
            for nervo in NERVOS
        },
        "mapa_forca_motora": {
            "maos": {
                lado: {
                    "forca": dict.fromkeys(MUSCULOS_MAO, FORCA_NORMAL),
                    "achados": dict.fromkeys(ACHADOS_GRAU_2_MAO, False),
                }
                for lado in ("direita", "esquerda")
            },
            "pes": {
                lado: {
                    "forca": dict.fromkeys(MUSCULOS_PE, FORCA_NORMAL),
                    "achados": dict.fromkeys(ACHADOS_GRAU_2_PE, False),
                }
                for lado in ("direito", "esquerdo")
            },
        },
        "mapa_sensibilidade_monofilamentos": {
            "maos": {lado: dict.fromkeys(PONTOS_MAO, "VERDE") for lado in ("direita", "esquerda")},
            "pes": {lado: dict.fromkeys(PONTOS_PE, "VERDE") for lado in ("direito", "esquerdo")},
        },
    }
