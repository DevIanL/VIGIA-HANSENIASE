"""Models do domínio do VigiaHanseníase.

Espelha o dicionário de dados em `.context/03-DICIONARI0-DADOS.md`. Cada classe usa
`Meta.db_table` para fixar no banco o nome físico exato do dicionário, enquanto o
nome da classe segue PascalCase como o linter exige.

As entidades são adicionadas tarefa a tarefa, conforme o `TASK.md`.
"""

from __future__ import annotations

import uuid

from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models


class UnidadeSaude(models.Model):
    """Ambulatório especializado ou UBS de referência do paciente.

    Base da territorialização descrita na Fase 1 do minimundo: toda pessoa é
    vinculada a uma unidade para permitir a busca ativa pelo ACS.
    """

    id_unidade = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nome_unidade = models.CharField("nome da unidade", max_length=255)
    bairro = models.CharField("bairro", max_length=255)

    class Meta:
        db_table = "unidade_saude"
        verbose_name = "Unidade de Saúde"
        verbose_name_plural = "Unidades de Saúde"
        ordering = ("nome_unidade",)

    def __str__(self) -> str:
        return f"{self.nome_unidade} ({self.bairro})"


class Pessoa(models.Model):
    """Cadastro central do sistema — Master Patient Index.

    Pacientes e contatos epidemiológicos moram na mesma tabela de propósito: quando
    um contato monitorado adoece, ele vira paciente ativo sem gerar cadastro novo
    nem perder o histórico de vigilância.
    """

    class Sexo(models.TextChoices):
        MASCULINO = "M", "Masculino"
        FEMININO = "F", "Feminino"

    class EstadoCivil(models.TextChoices):
        SOLTEIRO = "SOLTEIRO", "Solteiro(a)"
        CASADO = "CASADO", "Casado(a)"
        UNIAO_CONSENSUAL = "UNIAO_CONSENSUAL", "União consensual"
        SEPARADO = "SEPARADO", "Separado(a) / Divorciado(a)"
        VIUVO = "VIUVO", "Viúvo(a)"
        IGNORADO = "IGNORADO", "Ignorado"

    class Cor(models.TextChoices):
        """Classificação de cor/raça do IBGE, conforme a ficha do SINAN."""

        BRANCA = "BRANCA", "Branca"
        PRETA = "PRETA", "Preta"
        PARDA = "PARDA", "Parda"
        AMARELA = "AMARELA", "Amarela"
        INDIGENA = "INDIGENA", "Indígena"
        IGNORADA = "IGNORADA", "Ignorada"

    class Escolaridade(models.TextChoices):
        """Faixas de escolaridade da ficha de notificação do SINAN."""

        ANALFABETO = "ANALFABETO", "Analfabeto"
        FUND_1_4_INCOMPLETO = "FUND_1_4_INCOMPLETO", "1ª a 4ª série incompleta do fundamental"
        FUND_4_COMPLETO = "FUND_4_COMPLETO", "4ª série completa do fundamental"
        FUND_5_8_INCOMPLETO = "FUND_5_8_INCOMPLETO", "5ª a 8ª série incompleta do fundamental"
        FUND_COMPLETO = "FUND_COMPLETO", "Ensino fundamental completo"
        MEDIO_INCOMPLETO = "MEDIO_INCOMPLETO", "Ensino médio incompleto"
        MEDIO_COMPLETO = "MEDIO_COMPLETO", "Ensino médio completo"
        SUPERIOR_INCOMPLETO = "SUPERIOR_INCOMPLETO", "Educação superior incompleta"
        SUPERIOR_COMPLETO = "SUPERIOR_COMPLETO", "Educação superior completa"
        NAO_SE_APLICA = "NAO_SE_APLICA", "Não se aplica"
        IGNORADO = "IGNORADO", "Ignorado"

    class StatusGeral(models.TextChoices):
        """Situação da pessoa no ambulatório.

        `DESCARTADO` e `POS_ALTA` não constam nos exemplos do dicionário, mas o
        minimundo exige os dois: o caso descartado continua no banco só para
        estatística (Fase 1) e o curado entra no controle quinquenal (Fase 5).
        """

        SUSPEITO = "SUSPEITO", "Suspeito"
        EM_TRATAMENTO = "EM_TRATAMENTO", "Em tratamento"
        MONITORAMENTO = "MONITORAMENTO", "Monitoramento de contato"
        DESCARTADO = "DESCARTADO", "Descartado"
        POS_ALTA = "POS_ALTA", "Pós-alta (controle quinquenal)"

    id_pessoa = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # --- Identificação ---
    nome_completo = models.CharField("nome completo", max_length=255)
    data_nascimento = models.DateField("data de nascimento")
    # Único porque esta tabela é o Master Patient Index. Aceita nulo — e não string
    # vazia — porque contatos domiciliares costumam ser cadastrados sem o cartão em
    # mãos, e no PostgreSQL vários NULLs convivem sob uma constraint UNIQUE.
    cartao_sus = models.CharField(
        "cartão SUS",
        max_length=15,
        unique=True,
        null=True,
        blank=True,
        validators=(RegexValidator(r"^\d{15}$", "O cartão SUS deve ter exatamente 15 dígitos."),),
    )
    rg = models.CharField("RG", max_length=20, blank=True)
    telefone = models.CharField("telefone", max_length=20, blank=True)
    sexo = models.CharField("sexo", max_length=1, choices=Sexo.choices)
    nome_mae = models.CharField("nome da mãe", max_length=255, blank=True)
    nome_pai = models.CharField("nome do pai", max_length=255, blank=True)

    # --- Perfil sociodemográfico (SINAN) ---
    estado_civil = models.CharField(
        "estado civil",
        max_length=50,
        choices=EstadoCivil.choices,
        default=EstadoCivil.IGNORADO,
    )
    cor = models.CharField(
        "cor/raça", max_length=20, choices=Cor.choices, default=Cor.IGNORADA
    )
    escolaridade = models.CharField(
        "escolaridade",
        max_length=100,
        choices=Escolaridade.choices,
        default=Escolaridade.IGNORADO,
    )

    # --- Endereço e territorialização ---
    endereco = models.CharField("endereço", max_length=255, blank=True)
    bairro = models.CharField("bairro", max_length=255, blank=True)
    municipio = models.CharField("município", max_length=255, blank=True)
    ponto_referencia = models.CharField("ponto de referência", max_length=255, blank=True)

    # --- Situação no serviço ---
    status_geral = models.CharField(
        "status geral",
        max_length=50,
        choices=StatusGeral.choices,
        default=StatusGeral.SUSPEITO,
    )
    gestante = models.BooleanField("gestante", default=False)
    trimestre_gestacao = models.PositiveSmallIntegerField(
        "trimestre da gestação",
        null=True,
        blank=True,
        validators=(MinValueValidator(1), MaxValueValidator(3)),
    )

    # FK obrigatória (Tarefa 1.1). PROTECT: desativar uma unidade nunca pode
    # arrastar os prontuários dos pacientes vinculados a ela.
    unidade = models.ForeignKey(
        UnidadeSaude,
        on_delete=models.PROTECT,
        related_name="pessoas",
        db_column="id_unidade",
        verbose_name="unidade de saúde de referência",
    )

    class Meta:
        db_table = "pessoa"
        verbose_name = "Pessoa"
        verbose_name_plural = "Pessoas"
        ordering = ("nome_completo",)
        indexes = (
            models.Index(fields=("status_geral",), name="pessoa_status_geral_idx"),
            models.Index(fields=("nome_completo",), name="pessoa_nome_completo_idx"),
        )
        constraints = (
            models.CheckConstraint(
                condition=models.Q(gestante=True) | models.Q(trimestre_gestacao__isnull=True),
                name="pessoa_trimestre_apenas_se_gestante",
            ),
        )

    def __str__(self) -> str:
        return self.nome_completo
