#!/usr/bin/env python
"""Utilitario de linha de comando do Django para tarefas administrativas."""

from __future__ import annotations

import os
import sys


def main() -> None:
    """Executa as tarefas administrativas do projeto."""
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:  # pragma: no cover - ambiente mal configurado
        raise ImportError(
            "Nao foi possivel importar o Django. Confirme que ele esta instalado "
            "e que o ambiente virtual esta ativo."
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
