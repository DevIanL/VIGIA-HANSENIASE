"""Expoe a instancia do Celery para que as tasks sejam descobertas no boot."""

from core.celery import app as celery_app

__all__ = ("celery_app",)
