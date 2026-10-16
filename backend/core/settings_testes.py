"""Configuracao do pytest: a do projeto com um banco de testador fixo.

O pytest-django carrega os settings antes de qualquer conftest, entao o banco extra
dos testes de roteamento (ADR 08) precisa existir aqui. Ele so e criado quando um
teste o pede (`django_db(databases=["default", "amanda"])`).

`BANCOS_TESTE` comeca vazio mesmo que o backend/.env local o preencha: os testes
clinicos rodam no `default`, com contas como `medico` que nao tem banco proprio. Os
testes de roteamento o ligam com a fixture `homologacao`.

Os logs vao para uma pasta temporaria: um erro provocado de proposito num teste nao
pode aparecer no backend/logs/ do desenvolvedor como se fosse um erro de verdade.
"""

from __future__ import annotations

import tempfile
from pathlib import Path

from core.settings import *  # noqa: F403
from core.settings import DATABASES as _DATABASES_DO_PROJETO
from core.settings import _configuracao_de_logs

BANCOS_TESTE = []

DATABASES = {
    "default": _DATABASES_DO_PROJETO["default"],
    "amanda": {
        **_DATABASES_DO_PROJETO["default"],
        "NAME": f"{_DATABASES_DO_PROJETO['default']['NAME']}_amanda",
    },
}

LOGS_DIR = Path(tempfile.gettempdir()) / "vigia-hanseniase-testes-logs"
LOGGING = _configuracao_de_logs(LOGS_DIR)
