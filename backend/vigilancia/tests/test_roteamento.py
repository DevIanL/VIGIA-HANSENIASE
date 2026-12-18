"""Testes do roteamento por testador da homologação (ADR 08).

Exceção registrada à D6: o vazamento entre bancos é uma falha silenciosa. A tela do
Leo pareceria certa e mostraria os pacientes da Amanda — ou o teste dela cairia no
`default` e se misturaria com os dados do desenvolvedor.

`core/settings_testes.py` declara um banco `amanda` e deixa `BANCOS_TESTE` vazio; a
fixture `homologacao` (`conftest.py`) liga a homologação só nos testes que precisam dela.
"""

from __future__ import annotations

from datetime import date
from typing import Any, cast

import pytest
from django.contrib.admin.models import LogEntry
from django.contrib.auth.models import Group, User
from django.contrib.contenttypes.models import ContentType
from django.contrib.sessions.models import Session
from django.db import connections, router
from django.db.models import Model
from django.test import Client
from django.utils.functional import SimpleLazyObject

from vigilancia.bancos import banco_atual, banco_do_usuario, usando_banco, usuario_atual
from vigilancia.models import AvaliacaoNeurologica, FeedbackTeste, Pessoa, UnidadeSaude


def _vindo_de(objeto: Model, banco: str) -> Model:
    """Marca o objeto como lido de `banco`, sem precisar consultar."""
    objeto._state.db = banco
    return objeto


# --- Conta → banco ---------------------------------------------------------


def test_sem_homologacao_toda_conta_usa_o_default() -> None:
    assert banco_do_usuario(User(username="amanda")) == "default"
    assert banco_do_usuario(User(username="qualquer")) == "default"


def test_conta_com_o_nome_do_banco_usa_o_banco(homologacao: None) -> None:
    assert banco_do_usuario(User(username="amanda")) == "amanda"


def test_superusuario_usa_o_default(homologacao: None) -> None:
    assert banco_do_usuario(User(username="dev", is_superuser=True)) == "default"


def test_testadora_com_poder_de_admin_continua_no_proprio_banco(homologacao: None) -> None:
    assert banco_do_usuario(User(username="amanda", is_superuser=True)) == "amanda"


def test_conta_sem_banco_fica_sem_destino(homologacao: None) -> None:
    # Nunca o `default` por omissão: o middleware transforma o None em 403.
    assert banco_do_usuario(User(username="leo")) is None


# --- Contexto --------------------------------------------------------------


def test_fora_de_contexto_tudo_vai_ao_default() -> None:
    assert banco_atual() == "default"
    assert usuario_atual() is None
    assert router.db_for_read(Pessoa) == "default"
    assert router.db_for_write(Pessoa) == "default"


def test_contexto_aninhado_volta_ao_anterior() -> None:
    amanda = User(username="amanda")
    with usando_banco("amanda", amanda):
        with usando_banco("default"):
            assert (banco_atual(), usuario_atual()) == ("default", None)
        assert (banco_atual(), usuario_atual()) == ("amanda", amanda)
    assert (banco_atual(), usuario_atual()) == ("default", None)


def test_contexto_volta_mesmo_depois_de_erro() -> None:
    with pytest.raises(RuntimeError), usando_banco("amanda"):
        raise RuntimeError("falha no meio da requisição")
    assert banco_atual() == "default"


def test_banco_desconhecido_e_recusado_antes_da_consulta() -> None:
    with pytest.raises(ValueError, match="zeca"), usando_banco("zeca"):
        pass  # pragma: no cover
    assert banco_atual() == "default"


# --- Router ----------------------------------------------------------------


def test_modelos_clinicos_seguem_o_banco_da_vez() -> None:
    with usando_banco("amanda"):
        assert router.db_for_read(Pessoa) == "amanda"
        assert router.db_for_write(AvaliacaoNeurologica) == "amanda"


@pytest.mark.parametrize("modelo", [User, Group, Session, ContentType, LogEntry])
def test_tabelas_centrais_ficam_no_default(modelo: type[Model]) -> None:
    with usando_banco("amanda"):
        assert router.db_for_read(modelo) == "default"
        assert router.db_for_write(modelo) == "default"


def test_objeto_lido_continua_no_banco_de_origem() -> None:
    # `pessoa.unidade` de uma pessoa do banco da Amanda busca a unidade lá, mesmo
    # que o código já esteja fora do contexto dela.
    pessoa = _vindo_de(Pessoa(), "amanda")
    assert router.db_for_read(UnidadeSaude, instance=pessoa) == "amanda"


def test_usuario_nao_arrasta_a_ficha_para_o_default() -> None:
    # O profissional é lido no `default`, mas as fichas dele estão no banco da vez.
    profissional = _vindo_de(User(), "default")
    with usando_banco("amanda"):
        assert router.db_for_read(AvaliacaoNeurologica, instance=profissional) == "amanda"


def test_ficha_de_um_banco_pode_apontar_para_usuario_do_default() -> None:
    ficha = _vindo_de(AvaliacaoNeurologica(), "amanda")
    profissional = _vindo_de(User(), "default")
    assert router.allow_relation(ficha, profissional)


def test_usuario_da_requisicao_tambem_e_reconhecido_como_central() -> None:
    # O `request.user` chega como `SimpleLazyObject`; `type()` veria o embrulho e
    # recusaria gravar a ficha com o profissional logado (500 na API).
    ficha = _vindo_de(AvaliacaoNeurologica(), "amanda")
    profissional = cast(User, SimpleLazyObject(lambda: _vindo_de(User(), "default")))
    assert router.allow_relation(ficha, profissional)


def test_dois_objetos_clinicos_de_bancos_diferentes_nao_se_ligam() -> None:
    pessoa = _vindo_de(Pessoa(), "amanda")
    unidade = _vindo_de(UnidadeSaude(), "default")
    assert not router.allow_relation(pessoa, unidade)


def test_feedback_e_auditoria_so_existem_no_default() -> None:
    for modelo in ("FeedbackTeste", "RegistroAuditoria"):
        assert router.allow_migrate("default", "vigilancia", model_name=modelo)
        assert not router.allow_migrate("amanda", "vigilancia", model_name=modelo)


def test_o_resto_migra_em_todos_os_bancos() -> None:
    # `auth_user` inclusive: é onde fica o espelho dos usuários.
    assert router.allow_migrate("amanda", "vigilancia", model_name="pessoa")
    assert router.allow_migrate("amanda", "auth", model_name="user")


# --- Ponta a ponta no Postgres ----------------------------------------------


@pytest.mark.django_db(databases=["default", "amanda"])
def test_gravacao_cai_so_no_banco_da_vez() -> None:
    with usando_banco("amanda"):
        unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
        Pessoa.objects.create(
            nome_completo="Paciente da Amanda",
            data_nascimento=date(1990, 1, 1),
            sexo=Pessoa.Sexo.FEMININO,
            unidade=unidade,
        )
        assert Pessoa.objects.count() == 1

    assert Pessoa.objects.count() == 0
    assert UnidadeSaude.objects.count() == 0

    # Fora do contexto, a pessoa lida no banco da Amanda leva a unidade junto.
    pessoa = Pessoa.objects.using("amanda").get()
    assert pessoa.unidade.nome_unidade == "CMPDS"


@pytest.mark.django_db(databases=["default", "amanda"])
def test_tabelas_de_feedback_e_auditoria_so_existem_no_default() -> None:
    # O banco `amanda` dos testes foi migrado pelo router, como o `preparar_bancos` faz.
    for tabela in ("feedback_teste", "registro_auditoria"):
        assert tabela in connections["default"].introspection.table_names()
        assert tabela not in connections["amanda"].introspection.table_names()


@pytest.mark.django_db(databases=["default", "amanda"])
def test_feedback_gravado_no_contexto_do_testador_cai_no_default() -> None:
    amanda = User.objects.create_user("amanda", password="x")
    with usando_banco("amanda", amanda):
        FeedbackTeste.objects.create(
            tipo=FeedbackTeste.Tipo.ERRO,
            mensagem="Botão não responde",
            rota_atual="/farmacia",
            banco="amanda",
            usuario=amanda,
        )

    assert FeedbackTeste.objects.using("default").count() == 1


# --- Requisição (TenantMiddleware e sessão) ---------------------------------


def _conta(username: str, *, superusuario: bool = False) -> None:
    if superusuario:
        User.objects.create_superuser(username, password="x")
    else:
        User.objects.create_user(username, password="x")


def _logado(username: str, *, superusuario: bool = False) -> Client:
    """Sessão aberta direto, sem passar pelo `POST /api/sessao/`."""
    _conta(username, superusuario=superusuario)
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username=username, password="x")
    return cliente


def _entrar(username: str) -> tuple[Client, int, dict[str, Any]]:
    """Login pela API, como a tela faz: o cliente, o status e o corpo."""
    cliente = Client(headers={"accept": "application/json"})
    resposta = cliente.post(
        "/api/sessao/", {"usuario": username, "senha": "x"}, content_type="application/json"
    )
    return cliente, resposta.status_code, resposta.json()


def _cadastrar_pessoa(cliente: Client, unidade: UnidadeSaude) -> int:
    resposta = cliente.post(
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
    return resposta.status_code


@pytest.mark.django_db(databases=["default", "amanda"])
def test_amanda_grava_e_le_pela_api_so_no_proprio_banco(homologacao: None) -> None:
    unidade = UnidadeSaude.objects.using("amanda").create(nome_unidade="CMPDS", bairro="Centro")
    amanda = _logado("amanda")

    assert _cadastrar_pessoa(amanda, unidade) == 201
    assert Pessoa.objects.using("amanda").count() == 1
    assert Pessoa.objects.using("default").count() == 0
    assert amanda.get("/api/pessoas/").json()["count"] == 1
    # O contexto da requisição não vaza para o que roda depois dela.
    assert banco_atual() == "default"


@pytest.mark.django_db(databases=["default", "amanda"])
def test_superusuario_continua_no_default(homologacao: None) -> None:
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    dev = _logado("dev", superusuario=True)

    assert _cadastrar_pessoa(dev, unidade) == 201
    assert Pessoa.objects.using("default").count() == 1
    assert Pessoa.objects.using("amanda").count() == 0


@pytest.mark.django_db
def test_conta_sem_banco_tem_o_login_recusado(homologacao: None) -> None:
    _conta("leo")

    cliente, status, corpo = _entrar("leo")

    assert (status, corpo["codigo"]) == (403, "sem_banco_de_teste")
    assert cliente.get("/api/sessao/").json()["autenticado"] is False


@pytest.mark.django_db
def test_sessao_antiga_de_conta_sem_banco_e_barrada(homologacao: None) -> None:
    # Sessão aberta antes de a conta perder o banco: nada clínico responde, e a
    # sessão passa a valer como deslogada para a tela voltar ao login.
    leo = _logado("leo")

    resposta = leo.get("/api/pessoas/")

    assert resposta.status_code == 403
    assert resposta.json()["codigo"] == "sem_banco_de_teste"
    assert leo.get("/api/sessao/").json()["autenticado"] is False
    assert leo.get("/api/pessoas/").status_code == 403  # agora como anônimo


@pytest.mark.django_db
def test_sessao_informa_o_banco_da_conta(homologacao: None) -> None:
    _conta("amanda")
    _conta("dev", superusuario=True)

    _, status_amanda, amanda = _entrar("amanda")
    _, status_dev, dev = _entrar("dev")

    assert (status_amanda, amanda["banco"]) == (200, "amanda")
    assert (status_dev, dev["banco"]) == (200, "default")


@pytest.mark.django_db
def test_fora_da_homologacao_a_sessao_nao_tem_banco() -> None:
    _conta("medico")

    _, status, corpo = _entrar("medico")

    assert (status, corpo["banco"]) == (200, None)
