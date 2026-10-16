"""Configuracao do app de dominio do VigiaHanseniase."""

from django.apps import AppConfig


class VigilanciaConfig(AppConfig):
    """App que concentra o dominio clinico e epidemiologico do ambulatorio."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "vigilancia"
    verbose_name = "Vigilancia da Hanseniase"

    def ready(self) -> None:
        # Registra os signals: o espelho de usuarios nos bancos de teste (ADR 08).
        from vigilancia import espelho  # noqa: F401
