"""Cria os bancos de teste que faltam, migra todos e espelha os usuários (ADR 08).

    python manage.py preparar_bancos

Roda no `entrypoint.sh` no lugar do `migrate`. Com `BANCOS_TESTE` vazio só migra o
`default`, exatamente como antes. Com `BANCOS_TESTE=amanda,leo,monique`:

1. cria `vigia_db_amanda`, `vigia_db_leo` e `vigia_db_monique`, se ainda não existirem;
2. migra o `default` e depois cada banco de teste;
3. copia os usuários do `default` para cada banco de teste (`vigilancia/espelho.py`).

Pode rodar quantas vezes quiser: banco existente não é recriado, migração aplicada
não roda de novo, e o espelho atualiza em vez de duplicar. Nenhum dado é apagado.
"""

from __future__ import annotations

from typing import Any

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import DEFAULT_DB_ALIAS, connections

from vigilancia.bancos import bancos_de_teste, usando_banco
from vigilancia.espelho import espelhar_usuarios


class Command(BaseCommand):
    help = "Cria os bancos de teste que faltam, migra todos e espelha os usuários."

    def handle(self, *args: Any, **opcoes: Any) -> None:
        verbosidade = opcoes["verbosity"]
        bancos = bancos_de_teste()

        for banco in bancos:
            self._criar_se_faltar(banco)

        call_command("migrate", database=DEFAULT_DB_ALIAS, interactive=False, verbosity=verbosidade)
        for banco in bancos:
            self.stdout.write(f"Migrando o banco de teste {banco}...")
            # O contexto é uma segunda garantia: o que a migração consultar sem
            # declarar o banco cai no banco que está sendo migrado, nunca no `default`.
            with usando_banco(banco):
                call_command("migrate", database=banco, interactive=False, verbosity=verbosidade)
            copiados = espelhar_usuarios(banco)
            self.stdout.write(f"  {copiados} usuário(s) espelhado(s) em {banco}.")

        if bancos:
            self.stdout.write(self.style.SUCCESS(f"Bancos de teste prontos: {', '.join(bancos)}."))

    def _criar_se_faltar(self, banco: str) -> None:
        # O banco de teste ainda não existe, então a conexão para criá-lo é a do
        # `default`, que aponta para o mesmo servidor Postgres.
        nome = connections[banco].settings_dict["NAME"]
        conexao = connections[DEFAULT_DB_ALIAS]
        with conexao.cursor() as cursor:
            cursor.execute("SELECT 1 FROM pg_database WHERE datname = %s", [nome])
            if cursor.fetchone() is not None:
                return
            # CREATE DATABASE não aceita parâmetro; o nome vem de BANCOS_TESTE, já
            # validado em settings.py, e ainda passa pelo quote do backend.
            cursor.execute(f"CREATE DATABASE {conexao.ops.quote_name(nome)}")
        self.stdout.write(f"Banco {nome} criado.")
