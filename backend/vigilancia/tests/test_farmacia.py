"""Testes do bloqueio de planejamento familiar (decisão D6).

Esta é a regra que dá razão de existir ao sistema. O minimundo descreve um desvio
físico: a paciente sai da consulta e vai direto à farmácia, pulando a enfermagem. Em
uso de talidomida, isso significa levar a cartela para casa sem que ninguém tenha
confirmado que ela não está grávida.

Dois modos de falha são testados de propósito:

- **o bloqueio virar enfeite** — a tela recusa, mas a API aceita. Um teste posta
  direto no endpoint para garantir que a recusa é do backend;
- **o bloqueio pegar quem não devia** — travar todo mundo faria a equipe procurar um
  jeito de contornar o sistema, e aí a contenção se perde por completo.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.farmacia import IDADE_LIMITE_FERTIL, avaliar_dispensacao
from vigilancia.models import (
    ConfirmacaoDiagnostico,
    Pessoa,
    ReacaoHansenica,
    RegistroDose,
    UnidadeSaude,
    ValidacaoPlanejamentoFamiliar,
)

HOJE = timezone.localdate()
MES = HOJE.replace(day=1)


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def nova_paciente(
    unidade: UnidadeSaude,
    *,
    nome: str = "Paciente Fértil",
    sexo: str = Pessoa.Sexo.FEMININO,
    idade: int = 32,
) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=HOJE - timedelta(days=365 * idade + 30),
        sexo=sexo,
        unidade=unidade,
        status_geral=Pessoa.StatusGeral.EM_TRATAMENTO,
    )


def tratamento(pessoa: Pessoa) -> ConfirmacaoDiagnostico:
    return ConfirmacaoDiagnostico.objects.create(
        pessoa=pessoa,
        forma_clinica=ConfirmacaoDiagnostico.FormaClinica.VIRCHOWIANA,
        classificacao_operacional=ConfirmacaoDiagnostico.ClassificacaoOperacional.MB,
        esquema_terapeutico=ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_MB,
        modo_deteccao=ConfirmacaoDiagnostico.ModoDeteccao.ENCAMINHAMENTO,
    )


def em_talidomida(pessoa: Pessoa, *, encerrada: bool = False) -> ReacaoHansenica:
    return ReacaoHansenica.objects.create(
        pessoa=pessoa,
        tipo_reacao=ReacaoHansenica.TipoReacao.TIPO_2,
        medicacao=ReacaoHansenica.Medicacao.TALIDOMIDA,
        data_inicio=HOJE - timedelta(days=40),
        data_fim=HOJE - timedelta(days=5) if encerrada else None,
    )


def validar(
    pessoa: Pessoa,
    *,
    mes: date | None = None,
    beta: str = ValidacaoPlanejamentoFamiliar.ResultadoBetaHcg.NEGATIVO,
    anticoncepcional: bool = True,
) -> ValidacaoPlanejamentoFamiliar:
    return ValidacaoPlanejamentoFamiliar.objects.create(
        pessoa=pessoa,
        mes_referencia=mes or MES,
        resultado_beta_hcg=beta,
        data_anticoncepcional=HOJE if anticoncepcional else None,
    )


# ------------------------------------------------- Quando a regra NÃO se aplica


def test_homem_nao_e_bloqueado(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade, nome="Paciente Homem", sexo=Pessoa.Sexo.MASCULINO)
    em_talidomida(paciente)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is True
    assert decisao.aplica_regra is False


def test_mulher_acima_da_faixa_nao_e_bloqueada(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade, idade=IDADE_LIMITE_FERTIL + 3)
    em_talidomida(paciente)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is True
    assert decisao.aplica_regra is False


def test_mulher_sem_teratogenico_nao_e_bloqueada(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade)
    ReacaoHansenica.objects.create(
        pessoa=paciente,
        tipo_reacao=ReacaoHansenica.TipoReacao.TIPO_1,
        medicacao=ReacaoHansenica.Medicacao.PREDNISONA,
        data_inicio=HOJE,
    )

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is True
    assert decisao.aplica_regra is False


def test_reacao_encerrada_nao_bloqueia(unidade: UnidadeSaude) -> None:
    """Quem terminou a talidomida volta a ser dispensação comum."""
    paciente = nova_paciente(unidade)
    em_talidomida(paciente, encerrada=True)

    assert avaliar_dispensacao(paciente, HOJE).liberado is True


def test_borda_da_idade(unidade: UnidadeSaude) -> None:
    """A faixa é `< 55`: aos 54 ainda bloqueia, aos 55 não."""
    quase = nova_paciente(unidade, nome="Tem 54", idade=IDADE_LIMITE_FERTIL - 1)
    em_talidomida(quase)
    assert avaliar_dispensacao(quase, HOJE).aplica_regra is True

    limite = nova_paciente(unidade, nome="Tem 55", idade=IDADE_LIMITE_FERTIL)
    em_talidomida(limite)
    assert avaliar_dispensacao(limite, HOJE).aplica_regra is False


# ----------------------------------------------------- Quando a regra bloqueia


def test_sem_validacao_no_mes_bloqueia(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is False
    assert decisao.aplica_regra is True
    assert len(decisao.pendencias) == 2
    assert "Talidomida" in decisao.medicacoes_teratogenicas


def test_beta_hcg_positivo_bloqueia(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    validar(paciente, beta=ValidacaoPlanejamentoFamiliar.ResultadoBetaHcg.POSITIVO)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is False
    assert any("negativo" in p.lower() for p in decisao.pendencias)


def test_sem_anticoncepcional_bloqueia(unidade: UnidadeSaude) -> None:
    """Beta hCG negativo sozinho não basta: a regra exige as duas condições."""
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    validar(paciente, anticoncepcional=False)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is False
    assert any("anticoncepcional" in p.lower() for p in decisao.pendencias)


def test_validacao_do_mes_passado_nao_serve(unidade: UnidadeSaude) -> None:
    """A validação vale por mês de competência; a do mês anterior não libera hoje."""
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    mes_passado = (MES - timedelta(days=1)).replace(day=1)
    validar(paciente, mes=mes_passado)

    assert avaliar_dispensacao(paciente, HOJE).liberado is False


def test_validacao_completa_libera(unidade: UnidadeSaude) -> None:
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    validar(paciente)

    decisao = avaliar_dispensacao(paciente, HOJE)

    assert decisao.liberado is True
    assert decisao.aplica_regra is True
    assert decisao.pendencias == []


# ------------------------------------------- A recusa acontece de verdade na API


@pytest.fixture
def farmacia(db: None) -> Client:
    User.objects.create_user("farmacia", password="x")
    c = Client(headers={"accept": "application/json"})
    assert c.login(username="farmacia", password="x")
    return c


def test_api_recusa_a_dose_quando_bloqueado(unidade: UnidadeSaude, farmacia: Client) -> None:
    """O teste que impede o bloqueio de virar enfeite de tela.

    Se a recusa vivesse só no frontend, esta requisição entregaria a cartela — e o
    desvio físico teria apenas mudado de lugar.
    """
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    confirmacao = tratamento(paciente)

    resposta = farmacia.post(
        "/api/registros-doses/",
        {
            "confirmacao": str(confirmacao.pk),
            "numero_dose": 1,
            "data_visita": HOJE.isoformat(),
            "dose_supervisionada_tomada": True,
            "doses_domiciliares_entregues": 27,
        },
        content_type="application/json",
    )

    assert resposta.status_code == 400
    assert "bloqueio_planejamento_familiar" in resposta.json()
    assert RegistroDose.objects.count() == 0, "a cartela não pode ter sido registrada"


def test_api_libera_apos_a_enfermagem_validar(
    unidade: UnidadeSaude, farmacia: Client
) -> None:
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)
    confirmacao = tratamento(paciente)
    corpo = {
        "confirmacao": str(confirmacao.pk),
        "numero_dose": 1,
        "data_visita": HOJE.isoformat(),
        "dose_supervisionada_tomada": True,
        "doses_domiciliares_entregues": 27,
    }

    bloqueada = farmacia.post(
        "/api/registros-doses/", corpo, content_type="application/json"
    )
    assert bloqueada.status_code == 400

    validar(paciente)

    liberada = farmacia.post("/api/registros-doses/", corpo, content_type="application/json")
    assert liberada.status_code == 201, liberada.content
    assert RegistroDose.objects.count() == 1
    gravada = RegistroDose.objects.get()
    assert gravada.dose_supervisionada_tomada is True
    assert gravada.doses_domiciliares_entregues == 27


def test_api_nao_bloqueia_quem_a_regra_nao_alcanca(
    unidade: UnidadeSaude, farmacia: Client
) -> None:
    """Travar quem não devia faria a equipe procurar como contornar o sistema."""
    paciente = nova_paciente(unidade, nome="Homem PQT", sexo=Pessoa.Sexo.MASCULINO)
    em_talidomida(paciente)
    confirmacao = tratamento(paciente)

    resposta = farmacia.post(
        "/api/registros-doses/",
        {"confirmacao": str(confirmacao.pk), "numero_dose": 1, "data_visita": HOJE.isoformat()},
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.content


def test_endpoint_de_consulta_descreve_o_bloqueio(
    unidade: UnidadeSaude, farmacia: Client
) -> None:
    paciente = nova_paciente(unidade)
    em_talidomida(paciente)

    corpo = farmacia.get(f"/api/farmacia/dispensacao/?pessoa={paciente.pk}").json()

    assert corpo["liberado"] is False
    assert corpo["aplica_regra"] is True
    assert corpo["medicacoes_teratogenicas"] == ["Talidomida"]
    assert len(corpo["pendencias"]) == 2
    assert corpo["mes_referencia"] == MES.isoformat()
