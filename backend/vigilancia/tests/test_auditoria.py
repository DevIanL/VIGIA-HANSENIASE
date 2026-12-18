"""Testes da trilha de auditoria da homologação (`.context/07`, regra 3.3).

A trilha atravessa bancos: o registro clínico está no banco do testador, e a linha
de auditoria vai para o `default`. Os testes conferem os dois lados — o que foi
gravado, por quem, em qual banco — e o que não pode virar trilha: gravação desfeita
e carga feita por comando, sem usuário.
"""

from __future__ import annotations

from datetime import date

import pytest
from django.contrib.auth.models import User
from django.db import transaction
from django.test import Client
from pytest_django import DjangoCaptureOnCommitCallbacks

from vigilancia.bancos import usando_banco
from vigilancia.models import Pessoa, RegistroAuditoria, UnidadeSaude


def _nova_pessoa(unidade: UnidadeSaude) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo="Ana",
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
    )


@pytest.mark.django_db(databases=["default", "amanda"])
def test_cadastro_da_amanda_pela_api_entra_na_trilha_do_default(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    User.objects.create_user("amanda", password="x")
    amanda = Client(headers={"accept": "application/json"})
    assert amanda.login(username="amanda", password="x")
    unidade = UnidadeSaude.objects.using("amanda").create(nome_unidade="CMPDS", bairro="Centro")

    # A trilha espera o commit do banco da Amanda, não o do `default`.
    with django_capture_on_commit_callbacks(using="amanda", execute=True):
        resposta = amanda.post(
            "/api/pessoas/",
            {
                "nome_completo": "Ana",
                "data_nascimento": "1990-01-01",
                "sexo": "F",
                "cpf": "52998224725",
                "unidade": str(unidade.id_unidade),
            },
            content_type="application/json",
        )

    assert resposta.status_code == 201
    registro = RegistroAuditoria.objects.using("default").get()
    assert (registro.acao, registro.modelo, registro.banco) == ("CREATED", "Pessoa", "amanda")
    assert registro.usuario is not None and registro.usuario.username == "amanda"
    assert registro.id_registro == resposta.json()["id_pessoa"]
    assert registro.detalhes["registro"]["nome_completo"] == "Ana"
    assert registro.detalhes["registro"]["unidade_id"] == str(unidade.id_unidade)


@pytest.mark.django_db
def test_mudanca_de_situacao_anota_os_campos_gravados(
    django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks,
) -> None:
    usuario = User.objects.create_user("medico", password="x")
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")

    with usando_banco("default", usuario), django_capture_on_commit_callbacks(execute=True):
        pessoa = _nova_pessoa(unidade)
        # Como as regras de `regras.py` gravam a transição de situação.
        pessoa.status_geral = Pessoa.StatusGeral.EM_TRATAMENTO
        pessoa.save(update_fields=["status_geral"])

    criacao, alteracao = RegistroAuditoria.objects.order_by("criado_em")
    assert criacao.acao == "CREATED" and "campos_gravados" not in criacao.detalhes
    assert alteracao.acao == "UPDATED"
    assert alteracao.detalhes["campos_gravados"] == ["status_geral"]
    assert alteracao.detalhes["registro"]["status_geral"] == "EM_TRATAMENTO"


@pytest.mark.django_db
def test_exclusao_guarda_o_retrato_do_que_foi_apagado(
    django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks,
) -> None:
    usuario = User.objects.create_user("medico", password="x")
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    pessoa = _nova_pessoa(unidade)
    pk = str(pessoa.pk)

    with usando_banco("default", usuario), django_capture_on_commit_callbacks(execute=True):
        pessoa.delete()

    registro = RegistroAuditoria.objects.get()
    assert (registro.acao, registro.id_registro) == ("DELETED", pk)
    assert registro.detalhes["registro"]["nome_completo"] == "Ana"


@pytest.mark.django_db
def test_gravacao_desfeita_nao_deixa_auditoria_fantasma(
    django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks,
) -> None:
    usuario = User.objects.create_user("medico", password="x")
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")

    with (
        usando_banco("default", usuario),
        django_capture_on_commit_callbacks(execute=True),
        pytest.raises(RuntimeError),
        transaction.atomic(),
    ):
        _nova_pessoa(unidade)
        raise RuntimeError("falha depois de gravar")

    assert Pessoa.objects.count() == 0
    assert RegistroAuditoria.objects.count() == 0


@pytest.mark.django_db
def test_carga_sem_usuario_nao_entra_na_trilha(
    django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks,
) -> None:
    # Como o `popular_simulacao` e as tasks do Celery: nenhum usuário no contexto.
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")

    with django_capture_on_commit_callbacks(execute=True):
        _nova_pessoa(unidade)

    assert RegistroAuditoria.objects.count() == 0
