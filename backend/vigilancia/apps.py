"""Configuracao do app de dominio do VigiaHanseniase."""

from django.apps import AppConfig


class VigilanciaConfig(AppConfig):
    """App que concentra o dominio clinico e epidemiologico do ambulatorio."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "vigilancia"
    verbose_name = "Vigilancia da Hanseniase"

    def ready(self) -> None:
        # Registra os signals da homologacao (ADR 08): o espelho de usuarios nos
        # bancos de teste e a trilha de auditoria.
        from vigilancia import espelho, signals  # noqa: F401
