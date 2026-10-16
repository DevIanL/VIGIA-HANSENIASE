"""Testes dos canais de retorno da versão de testes (ADR 08).

O feedback e o relato de erro do frontend saem da tela de um testador, que está no
próprio banco, e precisam chegar ao painel único do desenvolvedor, no `default`,
dizendo de quem e de qual banco vieram — informação que o servidor preenche, nunca
o cliente.
"""

from __future__ import annotations

import logging
from collections.abc import Iterator

import pytest
from django.contrib.auth.models import User
from django.test import Client

from vigilancia.models import FeedbackTeste


def _logado(username: str) -> Client:
    User.objects.create_user(username, password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username=username, password="x")
    return cliente


def _enviar(cliente: Client, **corpo: object) -> int:
    return cliente.post("/api/feedbacks/", corpo, content_type="application/json").status_code


@pytest.fixture
def log_frontend() -> Iterator[list[logging.LogRecord]]:
    """Os registros que chegam ao logger do arquivo `erros_frontend.log`."""
    registros: list[logging.LogRecord] = []

    class Coletor(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            registros.append(record)

    coletor = Coletor()
    logger = logging.getLogger("vigilancia.frontend")
    logger.addHandler(coletor)
    yield registros
    logger.removeHandler(coletor)


# --- Feedback ----------------------------------------------------------------


@pytest.mark.django_db(databases=["default", "amanda"])
def test_feedback_da_amanda_cai_no_default_com_o_banco_dela(homologacao: None) -> None:
    amanda = _logado("amanda")

    status = _enviar(
        amanda,
        tipo="ERRO",
        mensagem="  O botão   não responde ",
        rota_atual="/farmacia",
        # Tentativas de se passar por outro: o servidor ignora os dois campos.
        banco="leo",
        usuario=999,
    )

    assert status == 201
    feedback = FeedbackTeste.objects.using("default").get()
    assert (feedback.usuario.username, feedback.banco) == ("amanda", "amanda")
    assert (feedback.tipo, feedback.rota_atual) == ("ERRO", "/farmacia")
    assert feedback.mensagem == "O botão não responde"
    assert feedback.resolvido is False


@pytest.mark.django_db
def test_feedback_sem_mensagem_e_recusado() -> None:
    cliente = _logado("medico")

    assert _enviar(cliente, tipo="SUGESTAO", mensagem="   ", rota_atual="/") == 400
    assert _enviar(cliente, tipo="ELOGIO", mensagem="Ótimo", rota_atual="/") == 400
    assert FeedbackTeste.objects.count() == 0


@pytest.mark.django_db
def test_testador_nao_le_o_feedback_dos_outros() -> None:
    cliente = _logado("medico")

    assert cliente.get("/api/feedbacks/").status_code == 405


@pytest.mark.django_db
def test_feedback_exige_login() -> None:
    anonimo = Client(headers={"accept": "application/json"})

    assert _enviar(anonimo, tipo="DUVIDA", mensagem="Como entro?", rota_atual="/") == 403


# --- Log do frontend ----------------------------------------------------------


@pytest.mark.django_db(databases=["default", "amanda"])
def test_erro_do_react_vai_para_o_log_com_rota_conta_e_banco(
    homologacao: None, log_frontend: list[logging.LogRecord]
) -> None:
    amanda = _logado("amanda")

    resposta = amanda.post(
        "/api/logs/frontend/",
        {
            "mensagem": "Cannot read properties of undefined (reading 'nome')",
            "pilha": "TypeError: ...\n    at Farmacia (Farmacia.tsx:42)",
            "pilha_componentes": "\n    at Farmacia\n    at Layout",
            "rota": "/farmacia",
        },
        content_type="application/json",
    )

    assert resposta.status_code == 204
    (registro,) = log_frontend
    texto = registro.getMessage()
    assert registro.levelno == logging.ERROR
    assert "Erro no React em /farmacia (conta amanda, banco amanda)" in texto
    assert "Farmacia.tsx:42" in texto


@pytest.mark.django_db
def test_relato_gigante_e_cortado_e_nao_recusado(log_frontend: list[logging.LogRecord]) -> None:
    cliente = _logado("medico")

    resposta = cliente.post(
        "/api/logs/frontend/",
        {"mensagem": "x" * 50_000, "pilha": "y" * 50_000},
        content_type="application/json",
    )

    assert resposta.status_code == 204
    texto = log_frontend[0].getMessage()
    assert len(texto) < 13_000
    assert "[cortado]" in texto


@pytest.mark.django_db
def test_log_do_frontend_exige_login(log_frontend: list[logging.LogRecord]) -> None:
    anonimo = Client(headers={"accept": "application/json"})

    resposta = anonimo.post(
        "/api/logs/frontend/", {"mensagem": "falha"}, content_type="application/json"
    )

    assert resposta.status_code == 403
    assert log_frontend == []
