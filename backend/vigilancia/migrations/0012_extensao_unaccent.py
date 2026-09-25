"""Habilita a extensão `unaccent` do PostgreSQL.

Os nomes guardam o acento (decisão da padronização), mas quem busca no balcão
digita "jose" e "conceicao". Com a extensão, os `search_fields` e os filtros de
território comparam sem acento dos dois lados.
"""

from django.contrib.postgres.operations import UnaccentExtension
from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("vigilancia", "0011_normalizar_texto_legado"),
    ]

    operations = [UnaccentExtension()]
