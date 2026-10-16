"""Qual banco atende o código que está rodando agora (ADR 08).

Na homologação cada testador tem o próprio banco Postgres: a conta `amanda` grava em
`vigia_db_amanda`, e o teste dela não interfere no do Leo. Os models clínicos não
sabem disso — não há coluna de tenant. Quem decide é o `TenantRouter`
(`vigilancia/routers.py`), que pergunta a este módulo qual é o banco da vez.

O banco da vez vive num `ContextVar`, e não num `threading.local`: o valor anterior
volta sozinho ao sair de `usando_banco()`, mesmo aninhado ou depois de uma exceção,
e o mesmo código serve à requisição (gunicorn), à task do Celery e ao comando de
manage. Fora de qualquer contexto, o banco é o `default`.

Este módulo não importa models: o router o carrega, e o router pode ser carregado
antes de o registro de apps estar pronto.
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from typing import TYPE_CHECKING

from django.conf import settings
from django.db import DEFAULT_DB_ALIAS, connections

if TYPE_CHECKING:
    from django.contrib.auth.models import User

_banco: ContextVar[str] = ContextVar("banco", default=DEFAULT_DB_ALIAS)
_usuario: ContextVar[User | None] = ContextVar("usuario", default=None)


def banco_atual() -> str:
    """O banco das consultas clínicas neste momento (`default` fora de contexto)."""
    return _banco.get()


def usuario_atual() -> User | None:
    """Quem fez a requisição em curso; `None` em task, comando ou anônimo."""
    return _usuario.get()


def bancos_de_teste() -> list[str]:
    """Os bancos dos testadores, na ordem de `BANCOS_TESTE` (vazio fora da homologação)."""
    return list(settings.BANCOS_TESTE)


@contextmanager
def usando_banco(banco: str, usuario: User | None = None) -> Iterator[None]:
    """Roteia para `banco` tudo o que rodar dentro do bloco.

    É assim que código sem requisição escolhe o banco: a task do Celery percorre os
    testadores, e `popular_simulacao --db=leo` popula o banco do Leo. Um alias que
    não está em `DATABASES` é recusado aqui, antes da primeira consulta — senão o
    erro apareceria longe, numa consulta qualquer.
    """
    if banco not in connections:
        raise ValueError(f"Banco desconhecido: {banco!r}. Os configurados: {list(connections)}.")
    marca_banco = _banco.set(banco)
    marca_usuario = _usuario.set(usuario)
    try:
        yield
    finally:
        _usuario.reset(marca_usuario)
        _banco.reset(marca_banco)


def banco_do_usuario(usuario: User) -> str | None:
    """O banco de uma conta autenticada, ou `None` se ela não tem banco.

    - Sem `BANCOS_TESTE` (desenvolvimento), todo mundo usa o `default`.
    - A conta cujo username é um dos bancos usa aquele banco: `amanda` → `amanda`.
      Vem antes do superusuário, para um testador com poderes de admin continuar
      no próprio banco.
    - O superusuário usa o `default`: é onde o desenvolvedor lê feedback e auditoria.
    - Qualquer outra conta fica sem banco. Ela é recusada (403), nunca mandada ao
      `default` em silêncio — misturaria o teste dela com os dados do desenvolvedor.
    """
    bancos = bancos_de_teste()
    if not bancos:
        return DEFAULT_DB_ALIAS
    if usuario.username in bancos:
        return usuario.username
    if usuario.is_superuser:
        return DEFAULT_DB_ALIAS
    return None
