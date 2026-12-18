"""Motor de alertas assíncrono do VigiaHanseníase (ADR 04).

O tratamento da hanseníase se perde por abandono silencioso: o paciente deixa de
voltar e ninguém percebe até ser tarde. Este módulo transforma esse silêncio em
sinal — varre os tratamentos ativos e classifica cada um pela janela de 28 dias
da PQT.

A classificação mora aqui, e não na tela, de propósito: o dashboard da Tarefa 4.2
e a task agendada precisam pintar exatamente as mesmas cores. `levantar_alertas_pqt`
é síncrona e pode ser chamada direto por uma view, sem passar pelo Celery.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Any, Final

from celery import shared_task
from django.db import DEFAULT_DB_ALIAS
from django.db.models import Count, Max
from django.utils import timezone

from vigilancia.bancos import bancos_de_teste, usando_banco
from vigilancia.models import ConfirmacaoDiagnostico

logger = logging.getLogger(__name__)

#: Intervalo entre doses supervisionadas da PQT.
INTERVALO_DOSE_DIAS: Final = 28

#: Dias desde a última dose a partir dos quais o paciente muda de cor no dashboard.
#: Amarelo antecipa o vencimento para dar tempo de busca ativa; vermelho marca a
#: falta, sem tolerância. Limiares definidos com a equipe.
DIAS_ALERTA_AMARELO: Final = 21
DIAS_ALERTA_VERMELHO: Final = 29

SITUACAO_EM_DIA: Final = "EM_DIA"
SITUACAO_AMARELO: Final = "AMARELO"
SITUACAO_VERMELHO: Final = "VERMELHO"

#: Quantas doses cada esquema terapêutico prevê. Um tratamento que já completou o
#: total fica aguardando alta e não deve ser cobrado de retorno.
DOSES_PREVISTAS: Final[dict[str, int]] = {
    ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_PB: 6,
    ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_MB: 12,
    ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_U: 6,
}


def classificar_retorno(dias_desde_ultima_dose: int) -> str:
    """Traduz dias de espera na cor que o paciente assume no dashboard."""
    if dias_desde_ultima_dose >= DIAS_ALERTA_VERMELHO:
        return SITUACAO_VERMELHO
    if dias_desde_ultima_dose >= DIAS_ALERTA_AMARELO:
        return SITUACAO_AMARELO
    return SITUACAO_EM_DIA


def levantar_alertas_pqt(referencia: date | None = None) -> list[dict[str, Any]]:
    """Classifica todo tratamento ativo pela janela de 28 dias.

    Args:
        referencia: data considerada "hoje". Existe para os testes conseguirem
            fixar o calendário; em produção fica como `None`.

    Returns:
        Uma linha por tratamento ativo, já ordenada por criticidade — o mais
        atrasado primeiro, que é a ordem em que a Tarefa 4.2 precisa exibir.

    A contagem parte da última dose registrada. Quando ainda não há nenhuma, parte
    da data de notificação: um paciente notificado que nunca voltou para a primeira
    dose é justamente quem mais precisa de busca ativa.
    """
    hoje = referencia or timezone.localdate()

    tratamentos = (
        ConfirmacaoDiagnostico.objects.filter(
            data_alta__isnull=True, pessoa__arquivado_em__isnull=True
        )
        .select_related("pessoa")
        .annotate(ultima_visita=Max("doses__data_visita"), doses_tomadas=Count("doses"))
    )

    alertas: list[dict[str, Any]] = []
    for tratamento in tratamentos:
        previstas = DOSES_PREVISTAS.get(tratamento.esquema_terapeutico, 12)
        if tratamento.doses_tomadas >= previstas:
            # Esquema completo: aguarda alta, não retorno.
            continue

        base = tratamento.ultima_visita or tratamento.data_notificacao
        dias = (hoje - base).days
        alertas.append(
            {
                "id_confirmacao": str(tratamento.pk),
                "id_pessoa": str(tratamento.pessoa_id),
                "paciente": tratamento.pessoa.nome_completo,
                "telefone": tratamento.pessoa.telefone,
                "unidade_id": str(tratamento.pessoa.unidade_id),
                "classificacao_operacional": tratamento.classificacao_operacional,
                "doses_tomadas": tratamento.doses_tomadas,
                "doses_previstas": previstas,
                "data_referencia": base.isoformat(),
                "houve_dose": tratamento.ultima_visita is not None,
                "dias_desde_ultima_dose": dias,
                "data_prevista_retorno": (base + timedelta(days=INTERVALO_DOSE_DIAS)).isoformat(),
                "dias_de_atraso": max(0, dias - INTERVALO_DOSE_DIAS),
                "situacao": classificar_retorno(dias),
            }
        )

    alertas.sort(key=lambda alerta: alerta["dias_desde_ultima_dose"], reverse=True)
    return alertas


# O shared_task do Celery nao e tipado, e o mypy strict trataria a funcao inteira
# como sem tipo por causa disso. O ignore e pontual para nao precisar desligar
# disallow_untyped_decorators no projeto todo.
@shared_task  # type: ignore[untyped-decorator]
def verificar_atrasos_pqt() -> dict[str, Any]:
    """Task agendada que registra no log quem está atrasado na PQT.

    Roda diariamente pelo Celery beat. O retorno é um resumo contável; o detalhe de
    cada paciente vai para o log, que é onde a equipe acompanha a execução.

    Uma task não tem requisição, então não tem banco da vez: ela percorre o
    `default` e cada banco de teste da homologação (ADR 08). O resumo do `default`
    fica no nível de cima, como sempre; os dos testadores vão em `bancos_teste`.
    """
    resumo = _verificar_no_banco(DEFAULT_DB_ALIAS)
    resumo["bancos_teste"] = {banco: _verificar_no_banco(banco) for banco in bancos_de_teste()}
    return resumo


def _verificar_no_banco(banco: str) -> dict[str, Any]:
    with usando_banco(banco):
        alertas = levantar_alertas_pqt()
    contagem = {
        SITUACAO_EM_DIA: 0,
        SITUACAO_AMARELO: 0,
        SITUACAO_VERMELHO: 0,
    }
    for alerta in alertas:
        contagem[alerta["situacao"]] += 1

    logger.info(
        "[PQT][%s] %s tratamentos ativos | em dia: %s | amarelo: %s | vermelho: %s",
        banco,
        len(alertas),
        contagem[SITUACAO_EM_DIA],
        contagem[SITUACAO_AMARELO],
        contagem[SITUACAO_VERMELHO],
    )
    for alerta in alertas:
        if alerta["situacao"] == SITUACAO_EM_DIA:
            continue
        logger.warning(
            "[PQT][%s][%s] %s - %s dias sem dose (dose %s de %s, retorno previsto %s)%s",
            banco,
            alerta["situacao"],
            alerta["paciente"],
            alerta["dias_desde_ultima_dose"],
            alerta["doses_tomadas"],
            alerta["doses_previstas"],
            alerta["data_prevista_retorno"],
            "" if alerta["houve_dose"] else " - nunca compareceu para a 1a dose",
        )

    return {
        "executado_em": timezone.localdate().isoformat(),
        "tratamentos_ativos": len(alertas),
        "em_dia": contagem[SITUACAO_EM_DIA],
        "amarelo": contagem[SITUACAO_AMARELO],
        "vermelho": contagem[SITUACAO_VERMELHO],
    }
