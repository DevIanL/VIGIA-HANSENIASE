"""Validação de documentos da pessoa.

Separado de `normalizacao.py` de propósito: lá se decide a **forma** em que o dado é
gravado; aqui, se ele é aceitável. O CPF chega já reduzido a dígitos pelo mapa de
normalização, e só então passa por estas regras.
"""

from __future__ import annotations

from django.core.exceptions import ValidationError


def digitos_verificadores_cpf(base: str) -> str:
    """Os dois dígitos verificadores dos 9 primeiros dígitos do CPF (módulo 11)."""
    digitos = [int(c) for c in base]
    for peso_inicial in (10, 11):
        soma = sum(d * p for d, p in zip(digitos, range(peso_inicial, 1, -1), strict=False))
        resto = soma % 11
        digitos.append(0 if resto < 2 else 11 - resto)
    return f"{digitos[-2]}{digitos[-1]}"


def validar_cpf(valor: str) -> None:
    """Recusa CPF que não tem 11 dígitos, que repete um só dígito ou cujo verificador
    não confere.

    O verificador existe para pegar erro de digitação: com ele, uma troca de dois
    números no balcão vira mensagem na tela em vez de um cadastro com CPF de outra
    pessoa — e, com a unicidade, um bloqueio indevido para essa outra pessoa depois.
    """
    if len(valor) != 11 or not valor.isdigit():
        raise ValidationError("O CPF deve ter exatamente 11 dígitos.", code="cpf_tamanho")
    if len(set(valor)) == 1:
        raise ValidationError("CPF inválido: todos os dígitos são iguais.", code="cpf_invalido")
    if digitos_verificadores_cpf(valor[:9]) != valor[9:]:
        raise ValidationError(
            "CPF inválido: dígito verificador não confere.", code="cpf_invalido"
        )
