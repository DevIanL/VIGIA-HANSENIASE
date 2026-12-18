from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.indicadores import proxima_baciloscopia
from vigilancia.models import (
    AcompanhamentoPosAlta,
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    DispensacaoReacao,
    Pessoa,
    ReacaoHansenica,
    UnidadeSaude,
)
from vigilancia.simulacao import popular, zerar

pytestmark = pytest.mark.django_db


@pytest.fixture
def paciente() -> Pessoa:
    return Pessoa.objects.create(
        nome_completo="Paciente teste",
        cpf="52998224725",
        data_nascimento=date(1980, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=UnidadeSaude.objects.create(nome_unidade="UBS teste"),
    )


def test_somente_admin_arquiva_paciente_com_historico(paciente: Pessoa) -> None:
    AtendimentoTriagem.objects.create(pessoa=paciente)
    cliente = Client()
    cliente.force_login(User.objects.create_user("profissional"))
    url = f"/api/pessoas/{paciente.pk}/"
    assert cliente.delete(url).status_code == 403
    cliente.force_login(User.objects.create_superuser("admin"))
    assert cliente.get(f"{url}prontuario/").json()["triagens"]
    assert cliente.delete(url).status_code == 204
    assert cliente.get(url).status_code == 404
    paciente.refresh_from_db()
    assert paciente.arquivado_em is not None
    assert AtendimentoTriagem.objects.filter(pessoa=paciente).exists()
    assert cliente.get("/api/triagens/").json()["count"] == 0


def test_baciloscopia_positiva_e_repetida_ate_zero(paciente: Pessoa) -> None:
    ficha = ConfirmacaoDiagnostico.objects.create(
        pessoa=paciente,
        data_notificacao=date(2018, 1, 1),
        forma_clinica="DIMORFA",
        classificacao_operacional="MB",
        esquema_terapeutico="PQT_MB",
        modo_deteccao="ENCAMINHAMENTO",
        data_alta=date(2019, 1, 1),
        tipo_alta="CURA",
        baciloscopia_diagnostico=Decimal("3.00"),
    )
    assert proxima_baciloscopia(ficha) == date(2019, 1, 1)
    ficha.baciloscopia_alta = Decimal("2.00")
    ficha.save()
    assert proxima_baciloscopia(ficha) == date(2020, 1, 1)
    exame = AcompanhamentoPosAlta.objects.create(
        confirmacao=ficha,
        ano_acompanhamento=6,
        data_avaliacao=date(2025, 1, 1),
        indice_baciloscopico=Decimal("1.00"),
    )
    assert exame.resultado_baciloscopia == "POSITIVA"
    assert proxima_baciloscopia(ficha) == date(2026, 1, 1)
    exame.indice_baciloscopico = Decimal("0.00")
    exame.save()
    assert proxima_baciloscopia(ficha) is None


def test_farmacia_inclui_reacao_pos_alta_e_bloqueia_talidomida(paciente: Pessoa) -> None:
    paciente.status_geral = Pessoa.StatusGeral.POS_ALTA
    paciente.save()
    reacao = ReacaoHansenica.objects.create(
        pessoa=paciente, tipo_reacao="TIPOS_1_E_2", medicacao="TALIDOMIDA"
    )
    cliente = Client()
    cliente.force_login(User.objects.create_user("farmacia"))
    assert cliente.get("/api/pessoas/?farmacia_ativa=true").json()["count"] == 1
    dados = {"reacao": str(reacao.pk), "quantidade": 2}
    url = "/api/dispensacoes-reacao/"
    assert cliente.post(url, dados, content_type="application/json").status_code == 400
    reacao.medicacao = ReacaoHansenica.Medicacao.PREDNISONA
    reacao.save()
    resposta = cliente.post(url, dados, content_type="application/json")
    assert resposta.status_code == 201, resposta.content
    assert resposta.json()["medicacao"] == "PREDNISONA"


def test_simulacao_tem_cpf_em_todos_os_cadastros_e_reseta_dispensacao() -> None:
    popular(timezone.localdate(), None)
    assert Pessoa.objects.exists()
    assert not Pessoa.objects.filter(cpf__isnull=True).exists()

    reacao = ReacaoHansenica.objects.filter(data_fim__isnull=True).first()
    assert reacao is not None
    DispensacaoReacao.objects.create(
        reacao=reacao, medicacao=reacao.medicacao, quantidade=1
    )

    zerar()
    assert not Pessoa.objects.exists()
    assert not DispensacaoReacao.objects.exists()
