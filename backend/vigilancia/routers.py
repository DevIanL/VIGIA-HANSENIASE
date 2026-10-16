"""Router de banco por testador da homologação (ADR 08).

Cada consulta clínica vai para o banco da vez (`bancos.banco_atual()`). As tabelas
centrais vão sempre para o `default`, seja qual for o banco da requisição:

- usuários, grupos, permissões, sessões, tipos de conteúdo e log do admin — o login
  é um só para todos os testadores;
- `FeedbackTeste` e `RegistroAuditoria` — o painel do desenvolvedor reúne o que
  vem de todos os bancos.

Sem `BANCOS_TESTE` o banco da vez é sempre o `default`, e o router não muda nada.
"""

from __future__ import annotations

from typing import Any

from django.db import DEFAULT_DB_ALIAS
from django.db.models import Model

from vigilancia.bancos import banco_atual

APPS_CENTRAIS = frozenset({"auth", "contenttypes", "sessions", "admin"})

# Só existem no `default`: nenhuma ficha clínica aponta para eles.
MODELOS_CENTRAIS = frozenset({"vigilancia.feedbackteste", "vigilancia.registroauditoria"})


def e_central(modelo: type[Model]) -> bool:
    """O modelo vive sempre no `default`?"""
    meta = modelo._meta
    return meta.app_label in APPS_CENTRAIS or meta.label_lower in MODELOS_CENTRAIS


def _objeto_central(objeto: Model) -> bool:
    # `__class__`, e não `type()`: o `request.user` chega embrulhado num
    # `SimpleLazyObject`, e só o `__class__` atravessa o embrulho até o `User`.
    return e_central(objeto.__class__)


class TenantRouter:
    """Escolhe o banco de cada consulta."""

    def db_for_read(self, model: type[Model], **hints: Any) -> str:
        return self._banco(model, hints)

    def db_for_write(self, model: type[Model], **hints: Any) -> str:
        return self._banco(model, hints)

    def _banco(self, model: type[Model], hints: dict[str, Any]) -> str:
        if e_central(model):
            return DEFAULT_DB_ALIAS
        # Um objeto já lido continua no banco de onde veio: `pessoa.unidade` busca a
        # unidade no banco da pessoa. O usuário não serve de pista — ele é central e
        # está no `default` mesmo quando a ficha dele está no banco da Amanda.
        instancia = hints.get("instance")
        if (
            isinstance(instancia, Model)
            and not _objeto_central(instancia)
            and instancia._state.db
        ):
            return instancia._state.db
        return banco_atual()

    def allow_relation(self, obj1: Model, obj2: Model, **hints: Any) -> bool | None:
        # Uma ficha do banco da Amanda aponta para o profissional, que é lido no
        # `default` — o espelho de usuários garante a mesma linha nos dois bancos.
        if _objeto_central(obj1) or _objeto_central(obj2):
            return True
        # Entre dois objetos clínicos vale a regra do Django: só no mesmo banco.
        return None

    def allow_migrate(
        self, db: str, app_label: str, model_name: str | None = None, **hints: Any
    ) -> bool | None:
        # Feedback e auditoria só existem no `default`. Todo o resto migra em todos
        # os bancos — inclusive `auth_user`, que recebe o espelho dos usuários.
        if model_name is not None and f"{app_label}.{model_name.lower()}" in MODELOS_CENTRAIS:
            return db == DEFAULT_DB_ALIAS
        return None
