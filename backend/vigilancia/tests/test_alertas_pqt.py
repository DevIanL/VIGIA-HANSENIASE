"""Testes da regra crítica de atraso da PQT (decisão D6).

O abandono de tratamento é o risco que este sistema existe para combater. Se esta
classificação errar, o paciente some do radar da equipe sem ninguém perceber — por
isso ela é testada nas bordas, e não só no caminho feliz.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest

from vigilancia.bancos import usando_banco
from vigilancia.models import ConfirmacaoDiagnostico, Pessoa, RegistroDose, UnidadeSaude
from vigilancia.tasks import (
    SITUACAO_AMARELO,
    SITUACAO_EM_DIA,
    SITUACAO_VERMELHO,
    classificar_retorno,
    levantar_alertas_pqt,
    verificar_atrasos_pqt,
)

HOJE = date(2026, 9, 15)


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def criar_tratamento(
    unidade: UnidadeSaude,
    nome: str,
    *,
    dias_desde_dose: int | None = None,
    doses: int = 0,
    esquema: str = ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_MB,
    dias_desde_notificacao: int = 0,
    alta: bool = False,
) -> ConfirmacaoDiagnostico:
    """Monta um tratamento com o histórico de doses já posicionado no calendário."""
    pessoa = Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
        status_geral=Pessoa.StatusGeral.EM_TRATAMENTO,
    )
    confirmacao = ConfirmacaoDiagnostico.objects.create(
        pessoa=pessoa,
        data_notificacao=HOJE - timedelta(days=dias_desde_notificacao),
        forma_clinica=ConfirmacaoDiagnostico.FormaClinica.DIMORFA,
        classificacao_operacional=ConfirmacaoDiagnostico.ClassificacaoOperacional.MB,
        esquema_terapeutico=esquema,
        modo_deteccao=ConfirmacaoDiagnostico.ModoDeteccao.ENCAMINHAMENTO,
        data_alta=HOJE if alta else None,
        tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA if alta else "",
    )
    if doses and dias_desde_dose is not None:
        # A última dose cai em `dias_desde_dose`; as anteriores recuam de 28 em 28.
        for numero in range(1, doses + 1):
            recuo = dias_desde_dose + 28 * (doses - numero)
            RegistroDose.objects.create(
                confirmacao=confirmacao,
                numero_dose=numero,
                data_visita=HOJE - timedelta(days=recuo),
            )
    return confirmacao


@pytest.mark.parametrize(
    ("dias", "esperado"),
    [
        (0, SITUACAO_EM_DIA),
        (20, SITUACAO_EM_DIA),
        (21, SITUACAO_AMARELO),  # borda: primeiro dia de aviso
        (28, SITUACAO_AMARELO),  # último dia dentro da janela
        (29, SITUACAO_VERMELHO),  # borda: primeiro dia de falta
        (90, SITUACAO_VERMELHO),
    ],
)
def test_classificacao_nas_bordas(dias: int, esperado: str) -> None:
    """As viradas de cor acontecem exatamente em 21 e 29 dias."""
    assert classificar_retorno(dias) == esperado


@pytest.mark.parametrize(
    ("dias_desde_dose", "esperado"),
    [(10, SITUACAO_EM_DIA), (25, SITUACAO_AMARELO), (40, SITUACAO_VERMELHO)],
)
def test_alerta_reflete_a_ultima_dose(
    unidade: UnidadeSaude, dias_desde_dose: int, esperado: str
) -> None:
    criar_tratamento(unidade, "Paciente Teste", dias_desde_dose=dias_desde_dose, doses=3)

    (alerta,) = levantar_alertas_pqt(referencia=HOJE)

    assert alerta["situacao"] == esperado
    assert alerta["dias_desde_ultima_dose"] == dias_desde_dose
    assert alerta["houve_dose"] is True


def test_sem_dose_conta_a_partir_da_notificacao(unidade: UnidadeSaude) -> None:
    """Quem foi notificado e nunca voltou é o caso mais urgente de busca ativa."""
    criar_tratamento(unidade, "Nunca Voltou", dias_desde_notificacao=45)

    (alerta,) = levantar_alertas_pqt(referencia=HOJE)

    assert alerta["situacao"] == SITUACAO_VERMELHO
    assert alerta["houve_dose"] is False
    assert alerta["dias_desde_ultima_dose"] == 45
    assert alerta["doses_tomadas"] == 0


def test_tratamento_completo_nao_e_cobrado(unidade: UnidadeSaude) -> None:
    """Quem tomou as 12 doses do MB aguarda alta, e não retorno."""
    criar_tratamento(unidade, "Completou MB", dias_desde_dose=60, doses=12)

    assert levantar_alertas_pqt(referencia=HOJE) == []


def test_tratamento_com_alta_sai_do_radar(unidade: UnidadeSaude) -> None:
    criar_tratamento(unidade, "Ja Recebeu Alta", dias_desde_dose=90, doses=4, alta=True)

    assert levantar_alertas_pqt(referencia=HOJE) == []


def test_pb_completa_com_seis_doses(unidade: UnidadeSaude) -> None:
    """O esquema PB termina em 6 doses; cobrar a sétima seria erro clínico."""
    criar_tratamento(
        unidade,
        "Completou PB",
        dias_desde_dose=60,
        doses=6,
        esquema=ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_PB,
    )

    assert levantar_alertas_pqt(referencia=HOJE) == []


def test_ordena_do_mais_critico_para_o_menos(unidade: UnidadeSaude) -> None:
    """A Tarefa 4.2 exibe a fila por criticidade: quem espera há mais tempo primeiro."""
    criar_tratamento(unidade, "Em Dia", dias_desde_dose=5, doses=1)
    criar_tratamento(unidade, "Muito Atrasado", dias_desde_dose=70, doses=2)
    criar_tratamento(unidade, "Proximo do Retorno", dias_desde_dose=22, doses=1)

    alertas = levantar_alertas_pqt(referencia=HOJE)

    assert [a["paciente"] for a in alertas] == [
        "Muito Atrasado",
        "Proximo do Retorno",
        "Em Dia",
    ]
    assert [a["situacao"] for a in alertas] == [
        SITUACAO_VERMELHO,
        SITUACAO_AMARELO,
        SITUACAO_EM_DIA,
    ]


def test_atraso_e_contado_a_partir_do_vencimento(unidade: UnidadeSaude) -> None:
    """`dias_de_atraso` desconta a janela de 28 dias e nunca fica negativo."""
    criar_tratamento(unidade, "Atrasado", dias_desde_dose=40, doses=1)
    criar_tratamento(unidade, "Dentro do Prazo", dias_desde_dose=10, doses=1)

    por_nome = {a["paciente"]: a for a in levantar_alertas_pqt(referencia=HOJE)}

    assert por_nome["Atrasado"]["dias_de_atraso"] == 12
    assert por_nome["Dentro do Prazo"]["dias_de_atraso"] == 0


def test_task_resume_a_situacao_da_coorte(
    unidade: UnidadeSaude, monkeypatch: pytest.MonkeyPatch
) -> None:
    # A task usa a data do sistema. Sem congelar o calendario, este teste passaria
    # hoje e falharia amanha.
    monkeypatch.setattr("vigilancia.tasks.timezone.localdate", lambda: HOJE)

    criar_tratamento(unidade, "Em Dia", dias_desde_dose=3, doses=1)
    criar_tratamento(unidade, "Amarelo", dias_desde_dose=23, doses=1)
    criar_tratamento(unidade, "Vermelho 1", dias_desde_dose=35, doses=1)
    criar_tratamento(unidade, "Vermelho 2", dias_desde_dose=50, doses=2)

    resumo = verificar_atrasos_pqt()

    assert resumo["tratamentos_ativos"] == 4
    assert resumo["em_dia"] == 1
    assert resumo["amarelo"] == 1
    assert resumo["vermelho"] == 2
    assert resumo["bancos_teste"] == {}  # fora da homologação só há o `default`


@pytest.mark.django_db(databases=["default", "amanda"])
def test_task_percorre_o_banco_de_cada_testador(
    homologacao: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    # A task não tem requisição, logo não tem banco da vez (ADR 08): sem percorrer
    # os bancos de teste, o atraso de um paciente da Amanda nunca seria visto.
    monkeypatch.setattr("vigilancia.tasks.timezone.localdate", lambda: HOJE)
    with usando_banco("amanda"):
        unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
        criar_tratamento(unidade, "Vermelho da Amanda", dias_desde_dose=35, doses=1)

    resumo = verificar_atrasos_pqt()

    assert resumo["tratamentos_ativos"] == 0
    amanda = resumo["bancos_teste"]["amanda"]
    assert (amanda["tratamentos_ativos"], amanda["vermelho"]) == (1, 1)
