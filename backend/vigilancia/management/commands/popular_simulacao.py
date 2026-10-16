"""Zera os dados clínicos e recria a simulação coerente do ambulatório.

    python manage.py popular_simulacao --zerar      # apaga e recria (pede confirmação)
    python manage.py popular_simulacao --verificar  # só confere o banco atual

A coorte e a matriz de coerência vivem em `vigilancia/simulacao.py`; a especificação,
em `.context/04-DADOS-POR-ETAPA.md`. Usuários nunca são apagados nem criados.
"""

from __future__ import annotations

from collections import Counter
from typing import Any

from django.conf import settings
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import router, transaction
from django.utils import timezone

from vigilancia.farmacia import avaliar_dispensacao, reacoes_teratogenicas_ativas
from vigilancia.models import Pessoa
from vigilancia.simulacao import popular, verificar_consistencia, zerar
from vigilancia.tasks import levantar_alertas_pqt


class Command(BaseCommand):
    help = "Zera os dados clínicos e recria a simulação coerente (usuários são mantidos)."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument(
            "--zerar",
            action="store_true",
            help="Apaga pessoas, fichas, doses e demais dados clínicos antes de popular.",
        )
        parser.add_argument(
            "--sim", action="store_true", help="Não pede confirmação antes de apagar."
        )
        parser.add_argument(
            "--verificar",
            action="store_true",
            help="Não grava nada: só confere o banco atual contra a matriz de dados por etapa.",
        )

    def handle(self, *args: Any, **opcoes: Any) -> None:
        if opcoes["verificar"]:
            self._relatar_consistencia()
            return

        if not settings.DEBUG:
            raise CommandError("Recusado: a simulação só roda com DJANGO_DEBUG ligado.")
        if Pessoa.objects.exists() and not opcoes["zerar"]:
            raise CommandError(
                "O banco já tem pessoas cadastradas. Use --zerar para apagá-las antes."
            )
        if opcoes["zerar"] and not opcoes["sim"]:
            resposta = input(
                "Isto apaga TODOS os dados clínicos (pessoas, fichas, doses, contatos...). "
                "Os usuários são mantidos. Digite 'sim' para continuar: "
            )
            if resposta.strip().lower() != "sim":
                raise CommandError("Cancelado; nada foi alterado.")

        profissional = User.objects.filter(is_superuser=True).order_by("date_joined").first()
        # O rollback só desfaz o que estiver no banco da transação: ela precisa abrir
        # onde a simulação grava (ADR 08), não no `default` por omissão.
        with transaction.atomic(using=router.db_for_write(Pessoa)):
            apagados = zerar() if opcoes["zerar"] else {}
            popular(timezone.localdate(), profissional)
            problemas = verificar_consistencia()
            if problemas:
                # Levantar dentro do atomic desfaz tudo, inclusive o que foi apagado.
                raise CommandError(
                    "Simulação incoerente; nada foi alterado:\n  " + "\n  ".join(problemas)
                )

        if apagados:
            self.stdout.write(f"Apagados: {sum(apagados.values())} registros.")
        self._resumo()

    def _relatar_consistencia(self) -> None:
        problemas = verificar_consistencia()
        if not problemas:
            self.stdout.write(self.style.SUCCESS("Banco coerente com a matriz de dados."))
            return
        self.stdout.write(self.style.WARNING(f"{len(problemas)} incoerência(s):"))
        for problema in problemas:
            self.stdout.write(f"  - {problema}")

    def _resumo(self) -> None:
        rotulos = dict(Pessoa.StatusGeral.choices)
        situacoes = Counter(Pessoa.objects.values_list("status_geral", flat=True))
        total = Pessoa.objects.count()
        self.stdout.write(self.style.SUCCESS(f"Simulação criada: {total} pessoas."))
        for situacao, total in situacoes.most_common():
            self.stdout.write(f"  {rotulos[situacao]}: {total}")

        cores = Counter(alerta["situacao"] for alerta in levantar_alertas_pqt())
        self.stdout.write(
            "PQT: "
            + ", ".join(f"{cor.lower().replace('_', ' ')} {total}" for cor, total in cores.items())
        )

        hoje = timezone.localdate()
        for pessoa in Pessoa.objects.filter(sexo=Pessoa.Sexo.FEMININO):
            if reacoes_teratogenicas_ativas(pessoa):
                decisao = avaliar_dispensacao(pessoa, hoje)
                situacao = "libera" if decisao.liberado else "BLOQUEIA"
                self.stdout.write(f"Farmácia {situacao}: {pessoa.nome_completo}")
