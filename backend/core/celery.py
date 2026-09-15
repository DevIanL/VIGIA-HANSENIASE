"""Instancia do Celery do VigiaHanseniase (ADR 04: motor de alertas assincrono)."""

from __future__ import annotations

import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "core.settings")

app = Celery("vigia_hanseniase")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()
