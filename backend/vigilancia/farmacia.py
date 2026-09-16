"""Bloqueio de planejamento familiar na dispensação da PQT.

Este módulo é a razão de existir do sistema.

O minimundo descreve um desvio **físico**: no ambulatório, a paciente sai da consulta
médica e vai direto à farmácia, pulando a sala da enfermagem. Quando ela está em uso
de medicamento teratogênico — talidomida, usada nas reações Tipo 2 — isso significa
levar para casa uma cartela sem que ninguém tenha confirmado que ela não está
grávida.

Uma parede não resolve o problema. O software resolve: a farmácia não consegue
registrar a entrega enquanto a enfermagem não tiver lançado, no mês, o Beta hCG
negativo **e** a aplicação do anticoncepcional.

**A decisão mora aqui, e a recusa acontece no `perform_create` do ViewSet.** Bloquear
só na tela seria encenação: qualquer requisição direta à API entregaria a cartela do
mesmo jeito, e o desvio físico teria apenas mudado de lugar.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

from vigilancia.models import Pessoa, ReacaoHansenica, ValidacaoPlanejamentoFamiliar

#: Idade a partir da qual a regra deixa de se aplicar, conforme o TASK.md.
IDADE_LIMITE_FERTIL: int = 55


@dataclass(frozen=True)
class DecisaoDispensacao:
    """Resposta única sobre entregar ou não a cartela.

    `aplica_regra` distingue os dois motivos de liberação: "a regra não alcança esta
    paciente" é diferente de "a regra alcança e foi cumprida". A tela precisa dizer
    qual é qual, senão a equipe não entende por que às vezes aparece exigência e às
    vezes não.
    """

    liberado: bool
    aplica_regra: bool
    motivo: str
    pendencias: list[str] = field(default_factory=list)
    medicacoes_teratogenicas: list[str] = field(default_factory=list)
    mes_referencia: str = ""
    validacao_id: str | None = None


def primeiro_dia_do_mes(quando: date) -> date:
    return quando.replace(day=1)


def reacoes_teratogenicas_ativas(pessoa: Pessoa) -> list[ReacaoHansenica]:
    """Reações em curso tratadas com medicação teratogênica."""
    return list(
        pessoa.reacoes_hansenicas.filter(
            medicacao__in=ReacaoHansenica.MEDICACOES_TERATOGENICAS,
            data_fim__isnull=True,
        )
    )


def avaliar_dispensacao(pessoa: Pessoa, competencia: date) -> DecisaoDispensacao:
    """Decide se a farmácia pode entregar a PQT a esta paciente neste mês.

    Args:
        pessoa: a paciente que veio buscar a cartela.
        competencia: qualquer dia do mês de referência; é normalizado para o dia 1.
    """
    mes = primeiro_dia_do_mes(competencia)
    rotulo_mes = mes.isoformat()

    if pessoa.sexo != Pessoa.Sexo.FEMININO:
        return DecisaoDispensacao(
            liberado=True,
            aplica_regra=False,
            motivo="O bloqueio de planejamento familiar não se aplica a este paciente.",
            mes_referencia=rotulo_mes,
        )

    if pessoa.idade >= IDADE_LIMITE_FERTIL:
        return DecisaoDispensacao(
            liberado=True,
            aplica_regra=False,
            motivo=(
                f"Paciente com {pessoa.idade} anos, fora da faixa de "
                f"{IDADE_LIMITE_FERTIL} anos considerada para o bloqueio."
            ),
            mes_referencia=rotulo_mes,
        )

    reacoes = reacoes_teratogenicas_ativas(pessoa)
    if not reacoes:
        return DecisaoDispensacao(
            liberado=True,
            aplica_regra=False,
            motivo="Sem medicamento teratogênico em uso no momento.",
            mes_referencia=rotulo_mes,
        )

    medicacoes = sorted({r.get_medicacao_display() for r in reacoes})
    validacao = pessoa.validacoes_planejamento_familiar.filter(mes_referencia=mes).first()

    if validacao is None:
        return DecisaoDispensacao(
            liberado=False,
            aplica_regra=True,
            motivo=(
                "Dispensação bloqueada: a enfermagem ainda não registrou a validação "
                f"do mês {mes:%m/%Y}."
            ),
            pendencias=[
                "Registrar o resultado do Beta hCG do mês.",
                "Registrar a aplicação do anticoncepcional injetável do mês.",
            ],
            medicacoes_teratogenicas=medicacoes,
            mes_referencia=rotulo_mes,
        )

    pendencias: list[str] = []
    if validacao.resultado_beta_hcg != ValidacaoPlanejamentoFamiliar.ResultadoBetaHcg.NEGATIVO:
        rotulo = validacao.get_resultado_beta_hcg_display() or "não informado"
        pendencias.append(f"Beta hCG do mês precisa ser negativo (consta: {rotulo}).")
    if validacao.data_anticoncepcional is None:
        pendencias.append("Aplicação do anticoncepcional injetável do mês não registrada.")

    if pendencias:
        return DecisaoDispensacao(
            liberado=False,
            aplica_regra=True,
            motivo=f"Dispensação bloqueada: validação do mês {mes:%m/%Y} incompleta.",
            pendencias=pendencias,
            medicacoes_teratogenicas=medicacoes,
            mes_referencia=rotulo_mes,
            validacao_id=str(validacao.pk),
        )

    return DecisaoDispensacao(
        liberado=True,
        aplica_regra=True,
        motivo=(
            f"Liberado: enfermagem validou Beta hCG negativo e anticoncepcional em "
            f"{mes:%m/%Y}."
        ),
        medicacoes_teratogenicas=medicacoes,
        mes_referencia=rotulo_mes,
        validacao_id=str(validacao.pk),
    )
