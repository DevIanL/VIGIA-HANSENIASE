"""Configuracao do pytest: a do projeto com um banco de testador fixo.

O pytest-django carrega os settings antes de qualquer conftest, entao o banco extra
dos testes de roteamento (ADR 08) precisa existir aqui. Ele so e criado quando um
teste o pede (`django_db(databases=["default", "amanda"])`).

`BANCOS_TESTE` comeca vazio mesmo que o backend/.env local o preencha: os testes
clinicos rodam no `default`, com contas como `medico` que nao tem banco proprio. Os
testes de roteamento o ligam com a fixture `settings`.
"""

from __future__ import annotations

from core.settings import *  # noqa: F403
from core.settings import DATABASES as _DATABASES_DO_PROJETO

BANCOS_TESTE = []

DATABASES = {
    "default": _DATABASES_DO_PROJETO["default"],
    "amanda": {
        **_DATABASES_DO_PROJETO["default"],
        "NAME": f"{_DATABASES_DO_PROJETO['default']['NAME']}_amanda",
    },
}
