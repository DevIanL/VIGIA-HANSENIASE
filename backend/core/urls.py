"""Roteamento raiz do projeto VigiaHanseníase."""

from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("vigilancia.urls")),
    # Login e logout da interface navegável do DRF. A API roda sob IsAuthenticated
    # (decisão D4), então sem esta rota não há como se autenticar pelo navegador.
    path("api-auth/", include("rest_framework.urls")),
]
