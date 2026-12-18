"""Trilha de auditoria da homologação (`.context/07`, regra 3.3; ADR 08).

Cada criação, alteração ou exclusão de `Pessoa`, `RegistroDose` e
`AvaliacaoNeurologica` feita por um usuário vira um `RegistroAuditoria` no banco
`default`, com a conta, o banco do testador e um retrato dos campos naquele momento.
As transições de situação de `regras.py` gravam com `save(update_fields=...)` e
entram como alteração, com os campos gravados anotados.

Três escolhas:

- **Só depois do commit.** O registro clínico está no banco do testador e a trilha
  no `default`; não há transação que abranja os dois. O `on_commit` do banco do
  testador garante que uma gravação desfeita não deixa auditoria fantasma.
- **Só ação de usuário.** Sem usuário no contexto (comando de manage, task do
  Celery) nada é registrado: o `popular_simulacao` geraria milhares de linhas que
  não dizem nada sobre o que os testadores fizeram.
- **Falha da trilha não desfaz o atendimento** (`robust`): o erro vai para o
  `erros_backend.log`, e a ficha do paciente continua gravada.
"""

from __future__ import annotations

import json
from typing import Any

from django.core.serializers.json import DjangoJSONEncoder
from django.db import DEFAULT_DB_ALIAS, transaction
from django.db.models import Model
from django.db.models.signals import post_delete, post_save

from vigilancia.bancos import usuario_atual
from vigilancia.models import (
    AvaliacaoNeurologica,
    DispensacaoReacao,
    Pessoa,
    RegistroAuditoria,
    RegistroDose,
)

MODELOS_AUDITADOS: tuple[type[Model], ...] = (
    Pessoa,
    RegistroDose,
    AvaliacaoNeurologica,
    DispensacaoReacao,
)


def retrato(instancia: Model) -> dict[str, Any]:
    """Os campos do registro em JSON puro (UUID, datas e Decimal viram texto).

    Usa `attname`, então chave estrangeira aparece como o id (`unidade_id`), sem
    consultar o objeto apontado.
    """
    campos = {
        campo.attname: getattr(instancia, campo.attname)
        for campo in instancia._meta.concrete_fields
    }
    resultado: dict[str, Any] = json.loads(json.dumps(campos, cls=DjangoJSONEncoder))
    return resultado


def _registrar(
    instancia: Model, acao: str, banco: str, campos_gravados: frozenset[str] | None
) -> None:
    usuario = usuario_atual()
    if usuario is None:
        return

    # Tudo lido agora, enquanto o objeto ainda está em memória (na exclusão, ele já
    # não existe no banco quando o commit acontecer).
    detalhes: dict[str, Any] = {"registro": retrato(instancia)}
    if campos_gravados is not None:
        detalhes["campos_gravados"] = sorted(campos_gravados)
    dados = {
        "acao": acao,
        "modelo": type(instancia).__name__,
        "id_registro": str(instancia.pk),
        "detalhes": detalhes,
        "banco": banco,
        "usuario_id": usuario.pk,
    }

    def gravar() -> None:
        RegistroAuditoria.objects.using(DEFAULT_DB_ALIAS).create(**dados)

    transaction.on_commit(gravar, using=banco, robust=True)


def auditar_gravacao(
    sender: type[Model],
    instance: Model,
    created: bool,
    raw: bool,
    using: str,
    update_fields: frozenset[str] | None,
    **kwargs: Any,
) -> None:
    if raw:
        return
    acao = RegistroAuditoria.Acao.CREATED if created else RegistroAuditoria.Acao.UPDATED
    _registrar(instance, acao, using, update_fields)


def auditar_exclusao(sender: type[Model], instance: Model, using: str, **kwargs: Any) -> None:
    _registrar(instance, RegistroAuditoria.Acao.DELETED, using, None)


for _modelo in MODELOS_AUDITADOS:
    post_save.connect(
        auditar_gravacao, sender=_modelo, dispatch_uid=f"auditoria-gravacao-{_modelo.__name__}"
    )
    post_delete.connect(
        auditar_exclusao, sender=_modelo, dispatch_uid=f"auditoria-exclusao-{_modelo.__name__}"
    )
