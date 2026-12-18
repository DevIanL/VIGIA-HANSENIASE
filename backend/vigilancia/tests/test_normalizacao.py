"""Testes da forma canônica do texto gravado.

As funções são testadas puras, e a API uma vez de ponta a ponta: é lá que a
normalização precisa acontecer antes da validação, senão o cartão SUS digitado com
espaços é recusado e a checagem de unicidade compara a forma errada.
"""

from __future__ import annotations

import importlib
from types import ModuleType

import pytest
from django.apps import apps as django_apps
from django.contrib.auth.models import User
from django.db import connection
from django.test import Client

from vigilancia.models import Pessoa, UnidadeSaude
from vigilancia.normalizacao import (
    normalizar_digitos,
    normalizar_digitos_ou_nulo,
    normalizar_documento,
    normalizar_nome,
    normalizar_texto_livre,
)


@pytest.mark.parametrize(
    ("digitado", "gravado"),
    [
        ("  mARIA  DA silva   DOS SANTOS ", "Maria da Silva dos Santos"),
        ("JOSÉ DE ARAÚJO E SOUZA", "José de Araújo e Souza"),
        ("anne-marie d'ávila", "Anne-Marie D'Ávila"),
        ("da silva", "Da Silva"),  # partícula no início continua maiúscula
        ("conjunto ceará ii", "Conjunto Ceará II"),
        ("rua das flores, 123, apto 4b", "Rua das Flores, 123, Apto 4B"),
        ("travessa da ubs norte", "Travessa da UBS Norte"),
        ("", ""),
    ],
)
def test_normalizar_nome(digitado: str, gravado: str) -> None:
    assert normalizar_nome(digitado) == gravado


def test_documentos_perdem_a_mascara() -> None:
    assert normalizar_digitos("(85) 99999-8888") == "85999998888"
    assert normalizar_digitos_ou_nulo("898 0012 3456 7890") == "898001234567890"
    assert normalizar_digitos_ou_nulo("  ") is None
    assert normalizar_documento("12.345.678-x") == "12345678X"


def test_texto_livre_preserva_caixa_e_quebra_de_linha() -> None:
    assert (
        normalizar_texto_livre("  PA 14x9,   HIV negativo \n\n  retorno   em 28 dias ")
        == "PA 14x9, HIV negativo\n\nretorno em 28 dias"
    )


@pytest.fixture
def cliente(db: None) -> Client:
    User.objects.create_user("recepcao", password="x")
    c = Client(headers={"accept": "application/json"})
    assert c.login(username="recepcao", password="x")
    return c


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="centro")


def _cadastro(unidade: UnidadeSaude, **campos: object) -> dict[str, object]:
    return {
        "nome_completo": "Ana",
        "data_nascimento": "1990-01-01",
        "sexo": "F",
        "cpf": "52998224725",
        "unidade": str(unidade.id_unidade),
        **campos,
    }


def test_api_grava_na_forma_canonica(cliente: Client, unidade: UnidadeSaude) -> None:
    resposta = cliente.post(
        "/api/pessoas/",
        _cadastro(
            unidade,
            nome_completo="  mARIA  DA silva ",
            telefone="(85) 99999-8888",
            cartao_sus="898 0012 3456 7890",
        ),
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.json()
    corpo = resposta.json()
    assert corpo["nome_completo"] == "Maria da Silva"
    assert corpo["telefone"] == "85999998888"
    assert corpo["cartao_sus"] == "898001234567890"
    # A sigla da unidade sobrevive; o bairro vira nome próprio.
    assert (unidade.nome_unidade, unidade.bairro) == ("CMPDS", "Centro")


def test_cartao_com_mascara_nao_fura_a_unicidade(cliente: Client, unidade: UnidadeSaude) -> None:
    Pessoa.objects.create(
        nome_completo="Ana",
        data_nascimento="1990-01-01",
        sexo="F",
        unidade=unidade,
        cartao_sus="898001234567890",
    )

    resposta = cliente.post(
        "/api/pessoas/",
        _cadastro(unidade, cartao_sus="898 0012 3456 7890"),
        content_type="application/json",
    )

    assert resposta.status_code == 400
    assert "cartao_sus" in resposta.json()


def test_cpf_com_mascara_grava_so_digitos(cliente: Client, unidade: UnidadeSaude) -> None:
    resposta = cliente.post(
        "/api/pessoas/",
        _cadastro(unidade, cpf="529.982.247-25"),
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.json()
    assert resposta.json()["cpf"] == "52998224725"


@pytest.mark.parametrize("cpf", ["529.982.247-26", "111.111.111-11", "529.982.247"])
def test_cpf_invalido_e_recusado(cliente: Client, unidade: UnidadeSaude, cpf: str) -> None:
    resposta = cliente.post(
        "/api/pessoas/", _cadastro(unidade, cpf=cpf), content_type="application/json"
    )

    assert resposta.status_code == 400
    assert "cpf" in resposta.json()


@pytest.mark.parametrize("cpf", ["", None])
def test_cpf_em_branco_e_recusado(cliente: Client, unidade: UnidadeSaude, cpf: str | None) -> None:
    resposta = cliente.post(
        "/api/pessoas/", _cadastro(unidade, cpf=cpf), content_type="application/json"
    )
    assert resposta.status_code == 400
    assert "cpf" in resposta.json()


def test_cadastro_sem_campo_cpf_e_recusado(cliente: Client, unidade: UnidadeSaude) -> None:
    dados = _cadastro(unidade)
    dados.pop("cpf")
    resposta = cliente.post("/api/pessoas/", dados, content_type="application/json")
    assert resposta.status_code == 400
    assert "cpf" in resposta.json()


def test_cpf_repetido_e_recusado(cliente: Client, unidade: UnidadeSaude) -> None:
    Pessoa.objects.create(
        nome_completo="Ana",
        data_nascimento="1990-01-01",
        sexo="F",
        unidade=unidade,
        cpf="52998224725",
    )

    resposta = cliente.post(
        "/api/pessoas/",
        _cadastro(unidade, cpf="529.982.247-25"),
        content_type="application/json",
    )

    assert resposta.status_code == 400
    assert "cpf" in resposta.json()


def _migracao_do_legado() -> ModuleType:
    return importlib.import_module("vigilancia.migrations.0011_normalizar_texto_legado")


def _rodar_migracao_do_legado() -> None:
    # O schema_editor só é construído, não aberto: a migração lê dele o banco em
    # que está rodando (`.connection.alias`), e nenhum DDL é executado.
    _migracao_do_legado().normalizar_legado(django_apps, connection.schema_editor())


def test_migracao_corrige_o_legado(unidade: UnidadeSaude) -> None:
    pessoa = Pessoa.objects.create(
        nome_completo="Ana", data_nascimento="1990-01-01", sexo="F", unidade=unidade
    )
    # .update() não passa pelo save(): é assim que o dado antigo está no banco.
    Pessoa.objects.filter(pk=pessoa.pk).update(
        nome_completo="JOÃO  DOS SANTOS", telefone="(85) 3333-4444", cartao_sus=""
    )

    _rodar_migracao_do_legado()

    pessoa.refresh_from_db()
    assert (pessoa.nome_completo, pessoa.telefone, pessoa.cartao_sus) == (
        "João dos Santos",
        "8533334444",
        None,
    )


def test_migracao_para_se_a_limpeza_duplicar_cartao(unidade: UnidadeSaude) -> None:
    # A coluna tem 15 posições: a máscara precisa caber nelas para existir no legado.
    for cartao in ("12345678901234", "1234567890123-4"):
        p = Pessoa.objects.create(
            nome_completo="Ana", data_nascimento="1990-01-01", sexo="F", unidade=unidade
        )
        Pessoa.objects.filter(pk=p.pk).update(cartao_sus=cartao)

    with pytest.raises(RuntimeError, match="cartao_sus=12345678901234"):
        _rodar_migracao_do_legado()


def test_busca_ignora_acento(cliente: Client, unidade: UnidadeSaude) -> None:
    Pessoa.objects.create(
        nome_completo="José da Conceição",
        data_nascimento="1990-01-01",
        sexo="M",
        unidade=unidade,
        bairro="São João",
    )

    def achados(consulta: str) -> int:
        resposta = cliente.get(f"/api/pessoas/?{consulta}")
        assert resposta.status_code == 200, resposta.json()
        return int(resposta.json()["count"])

    assert achados("search=jose conceicao") == 1
    assert achados("search=JOSÉ") == 1
    assert achados("bairro=sao joao") == 1
    assert achados("search=maria") == 0


def test_telefone_sem_ddd_e_recusado(cliente: Client, unidade: UnidadeSaude) -> None:
    resposta = cliente.post(
        "/api/pessoas/", _cadastro(unidade, telefone="9999-8888"), content_type="application/json"
    )

    assert resposta.status_code == 400
    assert "telefone" in resposta.json()
