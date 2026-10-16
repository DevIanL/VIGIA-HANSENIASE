"""Testes do espelho de usuários nos bancos de teste (ADR 08).

A ANS da Amanda vive em `vigia_db_amanda` e aponta para o profissional por chave
estrangeira. Sem uma cópia do usuário lá dentro, a ficha seria recusada no commit —
e na tela isso apareceria como "erro ao salvar" numa ficha perfeitamente válida.

`connections[...].check_constraints()` confere as chaves estrangeiras na hora, como
o Postgres faz no commit: dentro do teste a transação nunca é confirmada.
"""

from __future__ import annotations

from datetime import date

import pytest
from django.contrib.auth.models import User
from django.db import IntegrityError, connections, transaction
from pytest_django import DjangoCaptureOnCommitCallbacks

from vigilancia.ans import ficha_em_branco
from vigilancia.bancos import usando_banco
from vigilancia.espelho import espelhar_usuarios
from vigilancia.models import AvaliacaoNeurologica, Pessoa, UnidadeSaude

pytestmark = pytest.mark.django_db(databases=["default", "amanda"])


def _paciente_da_amanda() -> Pessoa:
    unidade = UnidadeSaude.objects.using("amanda").create(nome_unidade="CMPDS", bairro="Centro")
    return Pessoa.objects.using("amanda").create(
        nome_completo="Ana",
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
    )


def _ans_assinada_por(profissional: User) -> None:
    with usando_banco("amanda"):
        AvaliacaoNeurologica.objects.create(
            pessoa=_paciente_da_amanda(), profissional_responsavel=profissional, **ficha_em_branco()
        )
    connections["amanda"].check_constraints()


def test_conta_nova_e_copiada_com_o_mesmo_id_e_sem_senha(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    with django_capture_on_commit_callbacks(execute=True):
        amanda = User.objects.create_user("amanda", password="segredo", first_name="Amanda")

    copia = User.objects.using("amanda").get(pk=amanda.pk)
    assert (copia.username, copia.first_name) == ("amanda", "Amanda")
    assert not copia.has_usable_password()


def test_alteracao_da_conta_chega_a_copia(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    with django_capture_on_commit_callbacks(execute=True):
        amanda = User.objects.create_user("amanda", password="x")
    with django_capture_on_commit_callbacks(execute=True):
        amanda.first_name = "Amanda"
        amanda.save()

    assert User.objects.using("amanda").get(pk=amanda.pk).first_name == "Amanda"


def test_login_nao_reespelha(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    amanda = User.objects.create_user("amanda", password="x")

    with django_capture_on_commit_callbacks() as agendados:
        amanda.save(update_fields=["last_login"])

    assert agendados == []


def test_ficha_do_testador_aceita_o_profissional_espelhado(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    with django_capture_on_commit_callbacks(execute=True):
        amanda = User.objects.create_user("amanda", password="x")

    _ans_assinada_por(amanda)  # não levanta: a chave estrangeira encontra a cópia


def test_sem_o_espelho_a_ficha_seria_recusada() -> None:
    # Fora da homologação o signal não espelha: é o cenário que o espelho evita.
    amanda = User.objects.create_user("amanda", password="x")

    with pytest.raises(IntegrityError), transaction.atomic(using="amanda"):
        _ans_assinada_por(amanda)


def test_espelhar_todos_copia_quem_ja_existia() -> None:
    # O `preparar_bancos` faz isso ao subir: contas criadas antes do banco existir.
    existentes = [User.objects.create_user(nome, password="x") for nome in ("amanda", "dev")]

    assert espelhar_usuarios("amanda") == 2
    assert set(User.objects.using("amanda").values_list("pk", flat=True)) == {
        usuario.pk for usuario in existentes
    }


def test_conta_apagada_fica_inativa_na_copia(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    with django_capture_on_commit_callbacks(execute=True):
        amanda = User.objects.create_user("amanda", password="x")
    pk = amanda.pk

    with django_capture_on_commit_callbacks(execute=True):
        amanda.delete()

    assert User.objects.using("amanda").get(pk=pk).is_active is False


def test_username_reaproveitado_nao_colide_com_a_copia_antiga(
    homologacao: None, django_capture_on_commit_callbacks: DjangoCaptureOnCommitCallbacks
) -> None:
    with django_capture_on_commit_callbacks(execute=True):
        antiga = User.objects.create_user("amanda", password="x")
    pk_antigo = antiga.pk
    with django_capture_on_commit_callbacks(execute=True):
        antiga.delete()

    with django_capture_on_commit_callbacks(execute=True):
        nova = User.objects.create_user("amanda", password="x")

    copias = dict(User.objects.using("amanda").values_list("pk", "username"))
    assert copias == {pk_antigo: f"removido-{pk_antigo}", nova.pk: "amanda"}
