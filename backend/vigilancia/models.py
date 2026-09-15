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
from django.utils import timezone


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


class AtendimentoTriagem(models.Model):
    """Registro da recepção — a logística da chegada, antes do atendimento médico.

    É a "porta aberta" da Fase 1 do minimundo. O desfecho `DESCARTADO` encerra a
    jornada clínica mas **não apaga nada**: o registro continua no banco alimentando
    as estatísticas de produtividade do serviço.
    """

    class OrigemEncaminhamento(models.TextChoices):
        DEMANDA_ESPONTANEA = "DEMANDA_ESPONTANEA", "Demanda espontânea"
        UBS = "UBS", "Encaminhado pela UBS"
        BUSCA_ATIVA = "BUSCA_ATIVA", "Busca ativa / ACS"
        CONTATO_INTRADOMICILIAR = "CONTATO_INTRADOMICILIAR", "Contato intradomiciliar"
        OUTRO_SERVICO = "OUTRO_SERVICO", "Outro serviço de saúde"

    class Desfecho(models.TextChoices):
        ENCAMINHADO_CONSULTA = "ENCAMINHADO_CONSULTA", "Encaminhado para consulta"
        DESCARTADO = "DESCARTADO", "Descartado"

    id_triagem = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    data_hora_atendimento = models.DateTimeField("data e hora da chegada", default=timezone.now)
    origem_encaminhamento = models.CharField(
        "origem do encaminhamento",
        max_length=100,
        choices=OrigemEncaminhamento.choices,
        default=OrigemEncaminhamento.DEMANDA_ESPONTANEA,
    )
    desfecho = models.CharField(
        "desfecho da triagem",
        max_length=100,
        choices=Desfecho.choices,
        default=Desfecho.ENCAMINHADO_CONSULTA,
    )
    observacoes_iniciais = models.TextField("observações iniciais", blank=True)

    # PROTECT: a triagem é registro de produtividade do serviço e não pode ser
    # levada embora junto com o cadastro da pessoa.
    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="triagens",
        db_column="id_pessoa",
        verbose_name="pessoa atendida",
    )

    class Meta:
        db_table = "atendimento_triagem"
        verbose_name = "Atendimento de Triagem"
        verbose_name_plural = "Atendimentos de Triagem"
        ordering = ("-data_hora_atendimento",)
        indexes = (
            # O ambulatório trabalha por turno da manhã: a fila do dia é a consulta
            # mais frequente da recepção (Tarefas 4.2 e 4.3).
            models.Index(fields=("-data_hora_atendimento",), name="triagem_data_hora_idx"),
        )

    def __str__(self) -> str:
        return f"Triagem de {self.pessoa.nome_completo} em {self.data_hora_atendimento:%d/%m/%Y}"


class AvaliacaoClinica(models.Model):
    """Consulta médica: anamnese e levantamento da suspeita clínica (SOAP)."""

    id_avaliacao_clinica = models.UUIDField(
        primary_key=True, default=uuid.uuid4, editable=False
    )
    data_hora_avaliacao_clinica = models.DateTimeField(
        "data e hora da consulta", default=timezone.now
    )
    motivo_investigacao_clinica = models.CharField(
        "motivo da investigação", max_length=100, blank=True
    )
    # Tempo relatado pelo paciente: com frequência ele não sabe precisar.
    tempo_doenca_meses = models.PositiveIntegerField(
        "tempo de doença (meses)", null=True, blank=True
    )
    historia_resumida = models.TextField("história resumida", blank=True)
    foco_suspeito = models.TextField("foco suspeito", blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="avaliacoes_clinicas",
        db_column="id_pessoa",
        verbose_name="paciente avaliado",
    )

    class Meta:
        db_table = "avaliacao_clinica"
        verbose_name = "Avaliação Clínica"
        verbose_name_plural = "Avaliações Clínicas"
        ordering = ("-data_hora_avaliacao_clinica",)

    def __str__(self) -> str:
        data = self.data_hora_avaliacao_clinica
        return f"Avaliação de {self.pessoa.nome_completo} em {data:%d/%m/%Y}"


class Lesao(models.Model):
    """Mapeamento gráfico das manchas — o "bonequinho" dermatológico.

    Subordinada à avaliação clínica: uma lesão é o achado de uma consulta
    específica, e não faz sentido isolada dela.
    """

    class TipoLesao(models.TextChoices):
        MACULA = "MACULA", "Mácula"
        PAPULA = "PAPULA", "Pápula"
        PLACA = "PLACA", "Placa"
        NODULO = "NODULO", "Nódulo"
        INFILTRACAO = "INFILTRACAO", "Infiltração"
        TUBERCULO = "TUBERCULO", "Tubérculo"
        OUTRO = "OUTRO", "Outro"

    id_lesao = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # Float e não inteiro para permitir coordenada normalizada (0.0 a 1.0), que
    # sobrevive ao redimensionamento do canvas do body map na Tarefa 4.4.
    coordenada_x = models.FloatField("coordenada X no canvas")
    coordenada_y = models.FloatField("coordenada Y no canvas")
    regiao_anatomica = models.CharField("região anatômica", max_length=100)
    tipo_lesao = models.CharField("tipo de lesão", max_length=50, choices=TipoLesao.choices)
    descricao_especifica = models.TextField("descrição específica", blank=True)

    # CASCADE é correto e seguro aqui: a lesão pertence à avaliação e não alcança
    # a Pessoa, que permanece protegida pelo PROTECT de AvaliacaoClinica.
    avaliacao_clinica = models.ForeignKey(
        AvaliacaoClinica,
        on_delete=models.CASCADE,
        related_name="lesoes",
        db_column="id_avaliacao_clinica",
        verbose_name="avaliação clínica de origem",
    )

    class Meta:
        db_table = "lesoes"
        verbose_name = "Lesão"
        verbose_name_plural = "Lesões"
        ordering = ("regiao_anatomica",)

    def __str__(self) -> str:
        return f"{self.get_tipo_lesao_display()} em {self.regiao_anatomica}"
