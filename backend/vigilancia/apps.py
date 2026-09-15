"""Configuracao do app de dominio do VigiaHanseniase."""

from django.apps import AppConfig


class VigilanciaConfig(AppConfig):
    """App que concentra o dominio clinico e epidemiologico do ambulatorio."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "vigilancia"
    verbose_name = "Vigilancia da Hanseniase"
