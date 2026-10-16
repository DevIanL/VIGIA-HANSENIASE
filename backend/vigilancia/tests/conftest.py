"""Fixtures compartilhadas pelos testes da homologação (ADR 08)."""

from __future__ import annotations

from collections.abc import Iterator

import pytest
from django.test import override_settings


@pytest.fixture
def homologacao() -> Iterator[None]:
    """Liga a homologação com uma única testadora, a Amanda.

    O banco `amanda` já existe em `core/settings_testes.py`; aqui só se liga a regra
    que manda a conta `amanda` para ele.
    """
    with override_settings(BANCOS_TESTE=["amanda"]):
        yield
