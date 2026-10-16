"""Espelho dos usuários do `default` em cada banco de teste (ADR 08).

Três fichas clínicas — ANS, validação de planejamento familiar e atendimento
multidisciplinar — guardam o `profissional_responsavel` como chave estrangeira para
`auth_user`. Na homologação a ficha da Amanda está em `vigia_db_amanda`, e o Postgres
não tem chave estrangeira entre bancos: sem uma linha de usuário com o mesmo id lá
dentro, a ficha seria recusada no commit.

Por isso cada usuário do `default` é copiado, com o mesmo id, para cada banco de
teste. A cópia serve só à chave estrangeira e ao `select_related` que exibe o nome
do profissional; a autenticação continua sempre no `default`. A senha nunca é
copiada — a cópia leva a senha inutilizável `"!"`.

A alternativa, `db_constraint=False` nos três campos, mudaria os models clínicos —
o que a regra 2.1.2 do `.context/07` proíbe.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Any

from django.contrib.auth.hashers import UNUSABLE_PASSWORD_PREFIX
from django.contrib.auth.models import User
from django.db import DEFAULT_DB_ALIAS, transaction
from django.db.models import CharField, Value
from django.db.models.functions import Cast, Concat
from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from vigilancia.bancos import bancos_de_teste

CAMPOS_ESPELHADOS = [
    "username",
    "first_name",
    "last_name",
    "email",
    "is_active",
    "is_staff",
    "is_superuser",
    "date_joined",
]

# Gravações que não mudam nada do que é espelhado: o login atualiza `last_login`, e
# a troca de hash da senha mexe só na senha, que nunca é copiada.
CAMPOS_QUE_NAO_ESPELHAM = frozenset({"last_login", "password"})


def espelhar_usuarios(banco: str, pks: Iterable[int] | None = None) -> int:
    """Copia (ou atualiza) os usuários do `default` em `banco`; devolve quantos.

    Sem `pks`, copia todos. Usa `bulk_create` com upsert, que não dispara signals —
    gravar no banco de teste não volta a acionar o espelho.
    """
    origem = User.objects.using(DEFAULT_DB_ALIAS).order_by("pk")
    if pks is not None:
        origem = origem.filter(pk__in=list(pks))
    copias = [
        User(pk=usuario.pk, password=UNUSABLE_PASSWORD_PREFIX, **_campos(usuario))
        for usuario in origem
    ]
    if not copias:
        return 0

    destino = User.objects.using(banco)
    # O username é único. Uma cópia antiga com o mesmo username e outro id (conta
    # apagada e recriada no `default`) é renomeada e desativada, senão o upsert
    # colidiria. Ela não pode ser apagada: as fichas a protegem (`PROTECT`).
    destino.filter(username__in=[copia.username for copia in copias]).exclude(
        pk__in=[copia.pk for copia in copias]
    ).update(
        username=Concat(Value("removido-"), Cast("id", CharField())),
        is_active=False,
    )
    destino.bulk_create(
        copias,
        update_conflicts=True,
        unique_fields=["id"],
        update_fields=CAMPOS_ESPELHADOS,
    )
    return len(copias)


def _campos(usuario: User) -> dict[str, Any]:
    return {campo: getattr(usuario, campo) for campo in CAMPOS_ESPELHADOS}


@receiver(post_save, sender=User)
def espelhar_usuario_salvo(
    sender: type[User],
    instance: User,
    raw: bool,
    using: str,
    update_fields: frozenset[str] | None,
    **kwargs: Any,
) -> None:
    """Leva para os bancos de teste a conta criada ou alterada no `default`."""
    if raw or using != DEFAULT_DB_ALIAS:
        return
    if update_fields is not None and update_fields <= CAMPOS_QUE_NAO_ESPELHAM:
        return
    bancos = bancos_de_teste()
    if not bancos:
        return
    pk = instance.pk

    def espelhar() -> None:
        for banco in bancos:
            espelhar_usuarios(banco, [pk])

    # Depois do commit: uma conta desfeita no `default` não deixa cópia órfã.
    # `robust`: uma falha no espelho (banco de teste ainda não criado) vai para o
    # log sem desfazer o cadastro; o `preparar_bancos` reespelha todos ao subir.
    transaction.on_commit(espelhar, using=DEFAULT_DB_ALIAS, robust=True)


@receiver(post_delete, sender=User)
def desativar_copias(sender: type[User], instance: User, using: str, **kwargs: Any) -> None:
    """Conta apagada no `default`: as cópias só são desativadas.

    Apagá-las pelo ORM não daria — as fichas do testador as protegem (`PROTECT`).
    """
    if using != DEFAULT_DB_ALIAS:
        return
    bancos = bancos_de_teste()
    pk = instance.pk

    def desativar() -> None:
        for banco in bancos:
            User.objects.using(banco).filter(pk=pk).update(is_active=False)

    transaction.on_commit(desativar, using=DEFAULT_DB_ALIAS, robust=True)
