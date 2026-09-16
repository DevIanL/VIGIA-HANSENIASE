"""Testes da situação da pessoa derivada da confirmação de diagnóstico.

A armadilha aqui é a recidiva. Uma pessoa acumula notificações ao longo da vida:
quem adoeceu de novo tem a ficha antiga encerrada por cura e a nova em tratamento.
Se o status fosse derivado da ficha que acabou de ser salva, corrigir um dado da
antiga devolveria o paciente para "pós-alta" — e ele sairia da lista de tratamento
ativo sem ninguém perceber.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.models import AtendimentoTriagem, ConfirmacaoDiagnostico, Pessoa, UnidadeSaude
from vigilancia.regras import aplicar_desfecho_triagem, aplicar_situacao_do_tratamento
from vigilancia.tasks import levantar_alertas_pqt


@pytest.fixture
def paciente(db: None) -> Pessoa:
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    return Pessoa.objects.create(
        nome_completo="Paciente SINAN",
        data_nascimento=date(1980, 2, 2),
        sexo=Pessoa.Sexo.MASCULINO,
        unidade=unidade,
        status_geral=Pessoa.StatusGeral.SUSPEITO,
    )


def notificar(
    pessoa: Pessoa,
    *,
    data_notificacao: date | None = None,
    alta: date | None = None,
    tipo_alta: str = "",
    sinan: str | None = None,
) -> ConfirmacaoDiagnostico:
    confirmacao = ConfirmacaoDiagnostico.objects.create(
        pessoa=pessoa,
        numero_sinan=sinan,
        data_notificacao=data_notificacao or timezone.localdate(),
        forma_clinica=ConfirmacaoDiagnostico.FormaClinica.DIMORFA,
        classificacao_operacional=ConfirmacaoDiagnostico.ClassificacaoOperacional.MB,
        esquema_terapeutico=ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_MB,
        modo_deteccao=ConfirmacaoDiagnostico.ModoDeteccao.ENCAMINHAMENTO,
        data_alta=alta,
        tipo_alta=tipo_alta,
    )
    aplicar_situacao_do_tratamento(pessoa)
    pessoa.refresh_from_db()
    return confirmacao


def test_notificacao_abre_tratamento(paciente: Pessoa) -> None:
    notificar(paciente)

    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO


def test_contato_monitorado_que_adoece_vira_paciente(paciente: Pessoa) -> None:
    """A conversão do minimundo, agora pelo lado do diagnóstico."""
    paciente.status_geral = Pessoa.StatusGeral.MONITORAMENTO
    paciente.save()

    notificar(paciente)

    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO


@pytest.mark.parametrize(
    ("tipo_alta", "status_esperado"),
    [
        (ConfirmacaoDiagnostico.TipoAlta.CURA, Pessoa.StatusGeral.POS_ALTA),
        (ConfirmacaoDiagnostico.TipoAlta.ERRO_DIAGNOSTICO, Pessoa.StatusGeral.DESCARTADO),
        (ConfirmacaoDiagnostico.TipoAlta.ABANDONO, Pessoa.StatusGeral.ABANDONO),
        (ConfirmacaoDiagnostico.TipoAlta.OBITO, Pessoa.StatusGeral.OBITO),
        (ConfirmacaoDiagnostico.TipoAlta.TRANSFERENCIA, Pessoa.StatusGeral.TRANSFERIDO),
    ],
)
def test_cada_tipo_de_alta_leva_a_sua_situacao(
    paciente: Pessoa, tipo_alta: str, status_esperado: str
) -> None:
    notificar(paciente, alta=timezone.localdate(), tipo_alta=tipo_alta)

    assert paciente.status_geral == status_esperado


def test_alta_tira_o_paciente_do_motor_de_alertas(paciente: Pessoa) -> None:
    notificar(paciente, data_notificacao=timezone.localdate() - timedelta(days=90))
    assert len(levantar_alertas_pqt()) == 1

    confirmacao = paciente.confirmacoes_diagnostico.get()
    confirmacao.data_alta = timezone.localdate()
    confirmacao.tipo_alta = ConfirmacaoDiagnostico.TipoAlta.CURA
    confirmacao.save()

    assert levantar_alertas_pqt() == []


def test_recidiva_mantem_o_paciente_em_tratamento(paciente: Pessoa) -> None:
    """Ficha antiga curada + ficha nova ativa: vale a mais recente."""
    hoje = timezone.localdate()
    antiga = notificar(
        paciente,
        data_notificacao=hoje - timedelta(days=2000),
        alta=hoje - timedelta(days=1800),
        tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA,
        sinan="2021000001",
    )
    assert paciente.status_geral == Pessoa.StatusGeral.POS_ALTA

    notificar(paciente, data_notificacao=hoje, sinan="2026000002")
    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO

    # Correção de um dado da ficha antiga não pode devolver o paciente ao pós-alta.
    antiga.modo_deteccao = ConfirmacaoDiagnostico.ModoDeteccao.EXAME_CONTATOS
    antiga.save()
    aplicar_situacao_do_tratamento(paciente)

    paciente.refresh_from_db()
    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO


def test_triagem_nao_retrocede_quem_teve_alta(paciente: Pessoa) -> None:
    """Óbito e abandono não voltam a ser "suspeito" por um desfecho de recepção."""
    notificar(
        paciente,
        alta=timezone.localdate(),
        tipo_alta=ConfirmacaoDiagnostico.TipoAlta.OBITO,
    )

    triagem = AtendimentoTriagem.objects.create(
        pessoa=paciente, desfecho=AtendimentoTriagem.Desfecho.ENCAMINHADO_CONSULTA
    )

    assert aplicar_desfecho_triagem(triagem) is False
    paciente.refresh_from_db()
    assert paciente.status_geral == Pessoa.StatusGeral.OBITO


def test_pessoa_sem_notificacao_nao_muda(paciente: Pessoa) -> None:
    assert aplicar_situacao_do_tratamento(paciente) is False
    assert paciente.status_geral == Pessoa.StatusGeral.SUSPEITO


def test_regra_vale_pela_api(paciente: Pessoa) -> None:
    User.objects.create_user("medico2", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="medico2", password="x")

    resposta = cliente.post(
        "/api/confirmacoes-diagnostico/",
        {
            "pessoa": str(paciente.pk),
            "forma_clinica": "VIRCHOWIANA",
            "classificacao_operacional": "MB",
            "esquema_terapeutico": "PQT_MB",
            "modo_deteccao": "ENCAMINHAMENTO",
        },
        content_type="application/json",
    )
    assert resposta.status_code == 201, resposta.content
    paciente.refresh_from_db()
    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO

    identificador = resposta.json()["id_confirmacao"]
    encerrar = cliente.patch(
        f"/api/confirmacoes-diagnostico/{identificador}/",
        {"data_alta": timezone.localdate().isoformat(), "tipo_alta": "CURA"},
        content_type="application/json",
    )
    assert encerrar.status_code == 200, encerrar.content
    paciente.refresh_from_db()
    assert paciente.status_geral == Pessoa.StatusGeral.POS_ALTA


def test_alta_sem_tipo_volta_400_e_nao_500(paciente: Pessoa) -> None:
    """Regressão: a CheckConstraint protegia o dado, mas vazava como erro 500.

    O cliente não consegue distinguir "seu formulário está incompleto" de "o servidor
    quebrou". A validação no serializer devolve 400 apontando o campo que falta; a
    constraint do banco segue como última linha de defesa.
    """
    User.objects.create_user("medico3", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="medico3", password="x")
    confirmacao = notificar(paciente)

    resposta = cliente.patch(
        f"/api/confirmacoes-diagnostico/{confirmacao.pk}/",
        {"data_alta": timezone.localdate().isoformat()},
        content_type="application/json",
    )

    assert resposta.status_code == 400
    assert "tipo_alta" in resposta.json()


def test_tipo_de_alta_sem_data_tambem_e_recusado(paciente: Pessoa) -> None:
    User.objects.create_user("medico4", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="medico4", password="x")
    confirmacao = notificar(paciente)

    resposta = cliente.patch(
        f"/api/confirmacoes-diagnostico/{confirmacao.pk}/",
        {"tipo_alta": "CURA"},
        content_type="application/json",
    )

    assert resposta.status_code == 400
    assert "data_alta" in resposta.json()


def test_recidiva_no_mesmo_dia_da_alta(paciente: Pessoa) -> None:
    """Regressão: duas fichas com a mesma data caíam no desempate por UUID.

    UUID não tem ordem cronológica, então a ficha antiga vencia por acaso e o paciente
    em recidiva continuava marcado como pós-alta — fora da lista de tratamento ativo.
    A regra passou a ser clínica: tratamento em curso sempre vence.
    """
    hoje = timezone.localdate()
    notificar(paciente, data_notificacao=hoje, alta=hoje,
              tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA, sinan="2026000601")
    assert paciente.status_geral == Pessoa.StatusGeral.POS_ALTA

    notificar(paciente, data_notificacao=hoje, sinan="2026000602")

    assert paciente.status_geral == Pessoa.StatusGeral.EM_TRATAMENTO
    assert paciente.confirmacoes_diagnostico.count() == 2


def test_entre_fichas_encerradas_vale_o_ultimo_desfecho(paciente: Pessoa) -> None:
    hoje = timezone.localdate()
    notificar(paciente, data_notificacao=hoje - timedelta(days=900),
              alta=hoje - timedelta(days=700),
              tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA, sinan="2024000001")
    notificar(paciente, data_notificacao=hoje - timedelta(days=400), alta=hoje,
              tipo_alta=ConfirmacaoDiagnostico.TipoAlta.ABANDONO, sinan="2025000001")

    assert paciente.status_geral == Pessoa.StatusGeral.ABANDONO


def test_duas_altas_no_mesmo_dia_valem_a_ultima_registrada(paciente: Pessoa) -> None:
    """Regressão: sem `criado_em`, duas altas do mesmo dia empatavam.

    A primeira correção só resolvia o caso de haver ficha aberta. Com todas encerradas
    na mesma data, a ordenação voltava a ser arbitrária e o desfecho exibido podia ser
    o antigo — um paciente que abandonou continuaria aparecendo como curado.
    """
    hoje = timezone.localdate()
    notificar(paciente, data_notificacao=hoje, alta=hoje,
              tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA, sinan="2026000701")
    notificar(paciente, data_notificacao=hoje, alta=hoje,
              tipo_alta=ConfirmacaoDiagnostico.TipoAlta.ABANDONO, sinan="2026000702")

    assert paciente.status_geral == Pessoa.StatusGeral.ABANDONO


def test_ordem_nao_depende_do_uuid(paciente: Pessoa) -> None:
    """Repete o cenário várias vezes: com UUID no desempate, falharia por acaso."""
    hoje = timezone.localdate()
    for i in range(8):
        pessoa = Pessoa.objects.create(
            nome_completo=f"Repetido {i}",
            data_nascimento=date(1990, 1, 1),
            sexo=Pessoa.Sexo.FEMININO,
            unidade=paciente.unidade,
        )
        notificar(pessoa, data_notificacao=hoje, alta=hoje,
                  tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA)
        notificar(pessoa, data_notificacao=hoje, alta=hoje,
                  tipo_alta=ConfirmacaoDiagnostico.TipoAlta.OBITO)
        assert pessoa.status_geral == Pessoa.StatusGeral.OBITO, f"falhou na volta {i}"
