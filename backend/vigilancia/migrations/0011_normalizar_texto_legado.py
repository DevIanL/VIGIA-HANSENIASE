"""Leva o texto gravado antes da 0010 para a forma canônica de `normalizacao.py`.

O mapa campo → função está congelado aqui, e não lido de `models.NORMALIZACAO`: uma
migração é retrato do schema na data dela, e ler o model atual quebraria o dia em
que um campo for renomeado.

Nada é apagado. Um telefone legado fora de 10/11 dígitos só perde a pontuação. Se a
limpeza fizer dois cartões SUS (ou dois números SINAN) ficarem iguais, a migração
para e lista os registros: fundir paciente é decisão humana, nunca efeito colateral.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

from django.db import migrations

from vigilancia.normalizacao import (
    Normalizador,
    normalizar_digitos,
    normalizar_digitos_ou_nulo,
    normalizar_documento,
    normalizar_nome,
    normalizar_texto_livre,
)

nome, livre = normalizar_nome, normalizar_texto_livre

MAPAS: dict[str, dict[str, Normalizador]] = {
    "UnidadeSaude": {"nome_unidade": livre, "bairro": nome},
    "Pessoa": {
        "nome_completo": nome,
        "nome_mae": nome,
        "nome_pai": nome,
        "acs_referencia": nome,
        "endereco": nome,
        "bairro": nome,
        "municipio": nome,
        "ponto_referencia": livre,
        "cartao_sus": normalizar_digitos_ou_nulo,
        "telefone": normalizar_digitos,
        "rg": normalizar_documento,
    },
    "AtendimentoTriagem": {"observacoes_iniciais": livre},
    "AvaliacaoClinica": {
        "motivo_investigacao_clinica": livre,
        "historia_resumida": livre,
        "foco_suspeito": livre,
    },
    "Lesao": {"regiao_anatomica": livre, "descricao_especifica": livre},
    "ConfirmacaoDiagnostico": {"numero_sinan": normalizar_digitos_ou_nulo},
    "RegistroDose": {"tipo_cartela": livre, "conduta_medica": livre},
    "MonitoramentoContato": {"conduta": livre},
    "ValidacaoPlanejamentoFamiliar": {"observacoes": livre},
    "ReacaoHansenica": {"conduta": livre},
    "AcompanhamentoPosAlta": {"conduta": livre},
    "AtendimentoMultidisciplinar": {"evolucao": livre},
}

# Campos únicos: a limpeza não pode fazer dois registros colidirem.
UNICOS = {"Pessoa": "cartao_sus", "ConfirmacaoDiagnostico": "numero_sinan"}

LOTE = 500


def _recusar_colisoes(modelo: Any, campo: str, normalizar: Normalizador, banco: str) -> None:
    por_valor: defaultdict[str, list[str]] = defaultdict(list)
    registros = modelo.objects.using(banco).exclude(**{f"{campo}__isnull": True})
    for pk, valor in registros.values_list("pk", campo):
        limpo = normalizar(valor)
        if limpo is not None:
            por_valor[limpo].append(str(pk))

    colisoes = {valor: pks for valor, pks in por_valor.items() if len(pks) > 1}
    if colisoes:
        linhas = "\n".join(f"  {campo}={v}: {', '.join(pks)}" for v, pks in colisoes.items())
        raise RuntimeError(
            f"{modelo.__name__}: registros ficariam com o mesmo {campo} depois da "
            f"normalização. Resolva os duplicados antes de migrar:\n{linhas}"
        )


def normalizar_legado(apps: Any, schema_editor: Any) -> None:
    # O banco que está sendo migrado, e não o que o router escolheria: com um banco
    # por testador (ADR 08), `migrate --database=amanda` normalizaria o `default`.
    banco = schema_editor.connection.alias

    for nome_modelo, campo in UNICOS.items():
        mapa = MAPAS[nome_modelo]
        _recusar_colisoes(apps.get_model("vigilancia", nome_modelo), campo, mapa[campo], banco)

    for nome_modelo, mapa in MAPAS.items():
        modelo = apps.get_model("vigilancia", nome_modelo)
        campos = list(mapa)
        alterados = []
        registros = modelo.objects.using(banco).only("pk", *campos)
        for registro in registros.iterator(chunk_size=LOTE):
            mudou = False
            for campo, normalizar in mapa.items():
                valor = getattr(registro, campo)
                if isinstance(valor, str):
                    limpo = normalizar(valor)
                    if limpo != valor:
                        setattr(registro, campo, limpo)
                        mudou = True
            if mudou:
                alterados.append(registro)
        modelo.objects.using(banco).bulk_update(alterados, campos, batch_size=LOTE)


class Migration(migrations.Migration):
    dependencies = [
        ("vigilancia", "0010_pessoa_telefone_so_digitos"),
    ]

    operations = [
        # Sem volta real: a grafia original não foi guardada. O reverso só permite
        # voltar o schema para a 0010.
        migrations.RunPython(normalizar_legado, migrations.RunPython.noop),
    ]
