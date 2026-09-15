"""Backend de filtros da API.

O `DjangoFilterBackend` padrão **ignora em silêncio** qualquer parâmetro que não
reconheça. `?perda_pelos=true` num endpoint que não declarou esse filtro devolve a
lista inteira, com HTTP 200 e cara de sucesso.

Em sistema clínico isso é perigoso de um jeito específico: a consulta "lesões com
sensibilidade térmica ausente" passaria a devolver *todas* as lesões, e quem lê o
resultado não teria como perceber. O erro se disfarça de resposta certa.

Este backend transforma esse silêncio em 400.
"""

from __future__ import annotations

from typing import Any

from django.db.models import QuerySet
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.views import APIView

#: Parâmetros que não são filtro de campo e que sempre podem aparecer na URL.
PARAMETROS_LIVRES = frozenset({"search", "ordering", "page", "page_size", "format"})


# django-filter nao publica stubs, entao a classe base chega como Any. O ignore e
# pontual para nao afrouxar disallow_subclassing_any no projeto inteiro.
class FiltrosEstritos(DjangoFilterBackend):  # type: ignore[misc]
    """Recusa parâmetros de filtro desconhecidos em vez de ignorá-los."""

    def filter_queryset(
        self, request: Request, queryset: QuerySet[Any], view: APIView
    ) -> QuerySet[Any]:
        filterset = self.get_filterset(request, queryset, view)
        if filterset is not None:
            desconhecidos = sorted(
                set(request.query_params) - set(filterset.filters) - PARAMETROS_LIVRES
            )
            if desconhecidos:
                raise ValidationError(
                    {
                        "detail": (
                            "Parâmetro de filtro desconhecido. A consulta foi recusada "
                            "para não devolver a lista inteira como se fosse o recorte "
                            "pedido."
                        ),
                        "filtros_desconhecidos": desconhecidos,
                        "filtros_aceitos": sorted(filterset.filters),
                    }
                )
        filtrado: QuerySet[Any] = super().filter_queryset(request, queryset, view)
        return filtrado
