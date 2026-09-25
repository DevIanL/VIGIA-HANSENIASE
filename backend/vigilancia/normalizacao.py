"""Forma canônica do texto gravado no banco.

Sem isto, o mesmo paciente aparecia como "MARIA DA SILVA" num cadastro e "maria da
silva" no outro, e o telefone ora com máscara, ora sem. As funções aqui são a
**única** definição de cada formato: o `save()` dos models e a entrada dos
serializers aplicam o mesmo mapa, e a migração de dados que corrigiu o legado
importa estas mesmas funções. Tela, API e banco não têm como divergir.

São funções puras de propósito, testáveis sem banco. Nenhuma apaga informação: o
texto clínico só perde espaço sobrando e mantém a caixa em que foi escrito.
"""

from __future__ import annotations

import re
from collections.abc import Callable

Normalizador = Callable[[str], str | None]

# Preposições e conjunção que ficam em minúsculo no meio do nome: "Maria da Silva".
PARTICULAS = frozenset({"da", "de", "do", "das", "dos", "e"})

# Siglas de serviço que aparecem em endereço e nome de ACS ("Conjunto UBS Norte").
SIGLAS = frozenset({"UBS", "UPA", "CAPS", "USF", "PSF", "ACS", "SUS", "CEO"})

# "Conjunto Ceará II", "Pedro Henrique III".
ROMANOS = frozenset({"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"})

_ESPACOS = re.compile(r"[ \t ]+")
_SEPARADORES_DE_NOME = re.compile(r"([-'’])")
_NAO_DIGITO = re.compile(r"\D")
_NAO_ALFANUMERICO = re.compile(r"[^0-9A-Z]")


def _capitalizar_palavra(palavra: str) -> str:
    # Hífen e apóstrofo começam palavra nova: "Anne-Marie", "D'Ávila".
    return "".join(
        parte if _SEPARADORES_DE_NOME.fullmatch(parte) else parte.capitalize()
        for parte in _SEPARADORES_DE_NOME.split(palavra)
    )


def normalizar_nome(valor: str) -> str:
    """Nome próprio, logradouro, bairro ou município: "Maria da Silva dos Santos"."""
    palavras = _ESPACOS.sub(" ", valor).strip().split(" ")
    resultado = []
    for posicao, palavra in enumerate(palavras):
        maiuscula = palavra.upper()
        if any(c.isdigit() for c in palavra) or maiuscula in SIGLAS or maiuscula in ROMANOS:
            # "4B", "UBS", "II" — número de casa, sigla e romano.
            resultado.append(maiuscula)
        elif posicao > 0 and palavra.lower() in PARTICULAS:
            resultado.append(palavra.lower())
        else:
            resultado.append(_capitalizar_palavra(palavra))
    return " ".join(p for p in resultado if p)


def normalizar_digitos(valor: str) -> str:
    """Telefone: só os dígitos. A máscara é coisa da tela."""
    return _NAO_DIGITO.sub("", valor)


def normalizar_digitos_ou_nulo(valor: str) -> str | None:
    """Cartão SUS e número SINAN: únicos e nulos até existirem.

    Vazio vira `None`, e não "", porque só vários NULLs convivem sob a constraint
    UNIQUE — dois cadastros sem cartão com "" colidiriam.
    """
    return _NAO_DIGITO.sub("", valor) or None


def normalizar_documento(valor: str) -> str:
    """RG: maiúsculas, só letras e dígitos ("12.345.678-x" → "12345678X")."""
    return _NAO_ALFANUMERICO.sub("", valor.upper())


def normalizar_texto_livre(valor: str) -> str:
    """Texto clínico: tira espaço sobrando e preserva quebras de linha e a caixa.

    A caixa não é tocada porque o conteúdo é do profissional — "PA 14x9", "HIV",
    uma ênfase proposital. Mudá-la seria reescrever o registro clínico.
    """
    linhas = (_ESPACOS.sub(" ", linha).strip() for linha in valor.strip().splitlines())
    return "\n".join(linhas)


def aplicar(mapa: dict[str, Normalizador], dados: dict[str, object]) -> None:
    """Normaliza, no próprio dicionário, os campos do mapa que vieram como texto."""
    for campo, normalizar in mapa.items():
        valor = dados.get(campo)
        if isinstance(valor, str):
            dados[campo] = normalizar(valor)
