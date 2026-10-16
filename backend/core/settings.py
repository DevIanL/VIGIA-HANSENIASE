"""Configuracao do projeto Django do VigiaHanseniase.

Referencias de spec:
- .context/01-STACK-REGRAS.md  -> stack obrigatoria (Django + DRF, PostgreSQL, Redis/Celery)
- DECISOES.md ADR 01/02/04/05  -> backend opinativo, JSONB, Celery, SPA React
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Any

import django_stubs_ext
from celery.schedules import crontab
from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

# Genericos do Django (ModelAdmin[Model], QuerySet[Model]) nao sao subscritiveis em
# runtime; este patch oficial do django-stubs os habilita. Sem ele, o mypy strict
# exigiria a parametrizacao que o Python recusaria ao importar.
django_stubs_ext.monkeypatch()

BASE_DIR = Path(__file__).resolve().parent.parent

# Carrega backend/.env quando existir (Django rodando fora do Docker).
load_dotenv(BASE_DIR / ".env")


def _env_bool(nome: str, padrao: bool) -> bool:
    """Le uma variavel de ambiente booleana aceitando 1/true/yes."""
    valor = os.environ.get(nome)
    if valor is None:
        return padrao
    return valor.strip().lower() in {"1", "true", "yes", "on"}


def _env_list(nome: str, padrao: str) -> list[str]:
    """Le uma variavel de ambiente separada por virgulas."""
    return [item.strip() for item in os.environ.get(nome, padrao).split(",") if item.strip()]


# --- Seguranca -------------------------------------------------------------

SECRET_KEY = os.environ.get(
    "DJANGO_SECRET_KEY",
    "django-insecure-lbj3ts^^=(4w(y*e_93uk%+uprk!n$-w5hf7#d*(zu*jqqd(ke",
)

DEBUG = _env_bool("DJANGO_DEBUG", True)

ALLOWED_HOSTS = _env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")


# --- Aplicacoes ------------------------------------------------------------

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Lookup `__unaccent`: a busca ignora acento ("jose" acha "José").
    "django.contrib.postgres",
    # Terceiros
    "rest_framework",
    "django_filters",
    "corsheaders",
    # Aplicacao de dominio
    "vigilancia",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    # Depende do usuario autenticado: escolhe o banco da requisicao (ADR 08).
    "vigilancia.middleware.TenantMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "core.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "core.wsgi.application"


# --- Banco de dados (ADR 02: PostgreSQL com JSONB) -------------------------

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "vigia_db"),
        "USER": os.environ.get("POSTGRES_USER", "admin"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "adminpassword"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# --- Bancos de teste da homologacao (ADR 08) -------------------------------
# Um banco Postgres por testador, no mesmo servidor do `default`.
# BANCOS_TESTE=amanda,leo,monique cria os aliases amanda, leo e monique, que
# apontam para vigia_db_amanda etc. A conta com o mesmo username usa aquele
# banco (vigilancia/bancos.py). Vazio, que e o padrao do desenvolvimento, so
# existe o `default` e o sistema se comporta exatamente como antes.

BANCOS_TESTE = _env_list("BANCOS_TESTE", "")


def _banco_de_teste(nome: str) -> dict[str, str]:
    """Copia a conexao do `default` trocando so o nome do banco."""
    # O nome vira alias e nome fisico do banco: so minusculas, digitos e `_`.
    if nome == "default" or not re.fullmatch(r"[a-z][a-z0-9_]*", nome):
        raise ImproperlyConfigured(
            f"BANCOS_TESTE: {nome!r} nao serve como nome de banco "
            "(use minusculas, digitos e _, comecando por letra; 'default' e reservado)."
        )
    return {**DATABASES["default"], "NAME": f"{DATABASES['default']['NAME']}_{nome}"}


DATABASES.update({nome: _banco_de_teste(nome) for nome in BANCOS_TESTE})

# Desvia cada consulta para o banco da requisicao; as tabelas de usuario,
# sessao, feedback e auditoria ficam sempre no `default`.
DATABASE_ROUTERS = ["vigilancia.routers.TenantRouter"]


# --- Autenticacao (D4: User nativo + Groups por perfil) --------------------

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]


# --- API (DRF) -------------------------------------------------------------

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_FILTER_BACKENDS": [
        # Recusa filtro desconhecido em vez de ignora-lo. Ver vigilancia/filtros.py.
        "vigilancia.filtros.FiltrosEstritos",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 25,
}

CORS_ALLOWED_ORIGINS = _env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")
CORS_ALLOW_CREDENTIALS = True
CSRF_TRUSTED_ORIGINS = CORS_ALLOWED_ORIGINS


# --- Celery / Redis (ADR 04) ----------------------------------------------
# Fora do Docker o Redis responde na 6380 do host (a 6379 ja esta ocupada).

CELERY_BROKER_URL = os.environ.get("REDIS_URL", "redis://localhost:6380/0")
CELERY_RESULT_BACKEND = CELERY_BROKER_URL
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = "America/Sao_Paulo"

CELERY_BEAT_SCHEDULE = {
    "verificar-atrasos-pqt": {
        "task": "vigilancia.tasks.verificar_atrasos_pqt",
        # Todo dia as 6h, antes de o ambulatorio abrir: a equipe encontra a lista
        # de busca ativa pronta quando chega para o turno da manha.
        "schedule": crontab(hour=6, minute=0),
    },
}


# --- Internacionalizacao ---------------------------------------------------
# CRITICO: a janela de 28 dias da PQT e os alertas de falta sao calculados em
# data local. Rodar em UTC deslocaria o vencimento das doses.

LANGUAGE_CODE = "pt-br"

TIME_ZONE = "America/Sao_Paulo"

USE_I18N = True

USE_TZ = True


# --- Arquivos estaticos ----------------------------------------------------

STATIC_URL = "static/"


# --- Logs fisicos (.context/07, regra 3.4) ----------------------------------
# Dois arquivos em backend/logs/ (no servidor, montada fora do container):
# - erros_backend.log: todo ERROR do processo web, inclusive os HTTP 500 com o
#   traceback (logger `django.request`);
# - erros_frontend.log: as excecoes do React enviadas a /api/logs/frontend/
#   (logger `vigilancia.frontend`).
# FileHandler sem rotacao: com varios workers do gunicorn escrevendo no mesmo
# arquivo, a rotacao de um deles cortaria o arquivo dos outros. `delay` so cria o
# arquivo no primeiro erro.

def _configuracao_de_logs(pasta: Path) -> dict[str, Any]:
    """O LOGGING com os dois arquivos em `pasta` (o pytest usa uma pasta temporaria)."""
    pasta.mkdir(parents=True, exist_ok=True)
    return {
        "version": 1,
        "disable_existing_loggers": False,
        "formatters": {
            "detalhado": {"format": "{asctime} {levelname} [{name}] {message}", "style": "{"},
        },
        "handlers": {
            "console": {"class": "logging.StreamHandler", "formatter": "detalhado"},
            "erros_backend": {
                "class": "logging.FileHandler",
                "filename": pasta / "erros_backend.log",
                "level": "ERROR",
                "formatter": "detalhado",
                "encoding": "utf-8",
                "delay": True,
            },
            "erros_frontend": {
                "class": "logging.FileHandler",
                "filename": pasta / "erros_frontend.log",
                "formatter": "detalhado",
                "encoding": "utf-8",
                "delay": True,
            },
        },
        # Tudo de WARNING para cima aparece no console (o `docker compose logs`), e
        # o que e ERROR tambem vai para o arquivo.
        "root": {"handlers": ["console", "erros_backend"], "level": "WARNING"},
        "loggers": {
            # Sem handler proprio: o padrao do Django so imprime com DEBUG ligado, e
            # na homologacao (DEBUG=0) um 500 sumiria do console. Assim tudo sobe ao
            # root, impresso uma vez so, com ou sem DEBUG.
            "django": {"handlers": [], "level": "INFO", "propagate": True},
            "vigilancia.frontend": {
                "handlers": ["erros_frontend"],
                "level": "INFO",
                "propagate": False,
            },
        },
    }


LOGS_DIR = BASE_DIR / "logs"
LOGGING = _configuracao_de_logs(LOGS_DIR)


# --- Email -----------------------------------------------------------------

MAILERS = {
    "default": {
        "BACKEND": "django.core.mail.backends.console.EmailBackend",
    },
}
