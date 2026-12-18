"""Models do domínio do VigiaHanseníase.

Espelha o dicionário de dados em `.context/03-DICIONARI0-DADOS.md`. Cada classe usa
`Meta.db_table` para fixar no banco o nome físico exato do dicionário, enquanto o
nome da classe segue PascalCase como o linter exige.

As entidades são adicionadas tarefa a tarefa, conforme o `TASK.md`.
"""

from __future__ import annotations

import uuid
from typing import Any, ClassVar

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.utils import timezone

from vigilancia.ans import calcular_gif
from vigilancia.multidisciplinar import calcular_derivados
from vigilancia.normalizacao import (
    Normalizador,
    normalizar_digitos,
    normalizar_digitos_ou_nulo,
    normalizar_documento,
    normalizar_nome,
    normalizar_texto_livre,
)
from vigilancia.validadores import validar_cpf


class ModeloNormalizado(models.Model):
    """Base que grava o texto sempre na forma canônica de `normalizacao.py`.

    `NORMALIZACAO` diz qual função vale para cada campo. O `save()` a aplica para
    quem grava pelo ORM (admin, shell, tasks), e os serializers leem o mesmo mapa
    para normalizar a entrada antes de validá-la.
    """

    NORMALIZACAO: ClassVar[dict[str, Normalizador]] = {}

    class Meta:
        abstract = True

    def save(self, *args: Any, **kwargs: Any) -> None:
        for campo, normalizar in self.NORMALIZACAO.items():
            valor = getattr(self, campo)
            if isinstance(valor, str):
                setattr(self, campo, normalizar(valor))
        super().save(*args, **kwargs)


class UnidadeSaude(ModeloNormalizado):
    """Ambulatório especializado ou UBS de referência do paciente.

    Base da territorialização descrita na Fase 1 do minimundo: toda pessoa é
    vinculada a uma unidade para permitir a busca ativa pelo ACS.
    """

    id_unidade = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    nome_unidade = models.CharField("nome da unidade", max_length=255)
    bairro = models.CharField("bairro", max_length=255)

    # O nome da unidade só perde espaço sobrando: é nome institucional, cheio de
    # siglas que o padrão de nome próprio estragaria ("CMPDS" viraria "Cmpds").
    NORMALIZACAO = {
        "nome_unidade": normalizar_texto_livre,
        "bairro": normalizar_nome,
    }

    class Meta:
        db_table = "unidade_saude"
        verbose_name = "Unidade de Saúde"
        verbose_name_plural = "Unidades de Saúde"
        ordering = ("nome_unidade",)

    def __str__(self) -> str:
        return f"{self.nome_unidade} ({self.bairro})"


class Pessoa(ModeloNormalizado):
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

        `CONTATO` é quem entra pela árvore de contatos de um paciente: está em
        vigilância, não sob suspeita. Reagente o leva a `MONITORAMENTO`; sintoma
        clínico, a `SUSPEITO`.
        """

        SUSPEITO = "SUSPEITO", "Suspeito"
        CONTATO = "CONTATO", "Contato em vigilância"
        EM_TRATAMENTO = "EM_TRATAMENTO", "Em tratamento"
        MONITORAMENTO = "MONITORAMENTO", "Monitoramento de contato"
        DESCARTADO = "DESCARTADO", "Descartado"
        POS_ALTA = "POS_ALTA", "Pós-alta (controle quinquenal)"
        ABANDONO = "ABANDONO", "Abandono de tratamento"
        OBITO = "OBITO", "Óbito"
        TRANSFERIDO = "TRANSFERIDO", "Transferido para outro serviço"

    id_pessoa = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    arquivado_em = models.DateTimeField("arquivado em", null=True, blank=True)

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
    # O cadastro exige CPF. NULL é mantido no banco para preservar registros antigos.
    cpf = models.CharField(  # noqa: DJ001 — NULL preserva cadastros antigos sem CPF.
        "CPF",
        max_length=11,
        unique=True,
        null=True,
        validators=(validar_cpf,),
    )
    rg = models.CharField("RG", max_length=20, blank=True)
    # Só dígitos (DDD + número); a máscara é aplicada na tela.
    telefone = models.CharField(
        "telefone",
        max_length=20,
        blank=True,
        validators=(
            RegexValidator(r"^(\d{10,11})?$", "Informe o telefone com DDD: 10 ou 11 dígitos."),
        ),
    )
    sexo = models.CharField("sexo", max_length=1, choices=Sexo.choices)
    nome_mae = models.CharField("nome da mãe", max_length=255, blank=True)
    nome_pai = models.CharField("nome do pai", max_length=255, blank=True)

    alergias_medicamentosas = models.BooleanField("alergias medicamentosas", null=True, blank=True)
    descricao_alergias_medicamentosas = models.TextField("quais alergias", blank=True)
    comorbidades = models.BooleanField("comorbidades", null=True, blank=True)
    descricao_comorbidades = models.TextField("quais comorbidades", blank=True)
    medicamentos_em_uso = models.BooleanField("medicamentos em uso", null=True, blank=True)
    descricao_medicamentos_em_uso = models.TextField("quais medicamentos", blank=True)

    # --- Perfil sociodemográfico (SINAN) ---
    estado_civil = models.CharField(
        "estado civil",
        max_length=50,
        choices=EstadoCivil.choices,
        default=EstadoCivil.IGNORADO,
    )
    cor = models.CharField("cor/raça", max_length=20, choices=Cor.choices, default=Cor.IGNORADA)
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

    # O minimundo pede territorialização por UBS **e** por ACS, mas o dicionário
    # só previa a unidade. Sem o agente, a busca ativa não tem a quem recorrer.
    acs_referencia = models.CharField("ACS de referência", max_length=255, blank=True)

    # FK obrigatória (Tarefa 1.1). PROTECT: desativar uma unidade nunca pode
    # arrastar os prontuários dos pacientes vinculados a ela.
    unidade = models.ForeignKey(
        UnidadeSaude,
        on_delete=models.PROTECT,
        related_name="pessoas",
        db_column="id_unidade",
        verbose_name="unidade de saúde de referência",
    )

    # Auto-relacionamento N:M destacado pela Tarefa 1.4: a arvore de contatos liga
    # Pessoa a Pessoa atraves de PossuiContato, que carrega os atributos do vinculo.
    contatos = models.ManyToManyField(
        "self",
        through="PossuiContato",
        through_fields=("paciente_indice", "contato"),
        symmetrical=False,
        related_name="pacientes_indice",
        verbose_name="contatos rastreados",
        blank=True,
    )

    NORMALIZACAO = {
        "nome_completo": normalizar_nome,
        "nome_mae": normalizar_nome,
        "nome_pai": normalizar_nome,
        "acs_referencia": normalizar_nome,
        "endereco": normalizar_nome,
        "bairro": normalizar_nome,
        "municipio": normalizar_nome,
        "ponto_referencia": normalizar_texto_livre,
        "cartao_sus": normalizar_digitos_ou_nulo,
        "cpf": normalizar_digitos_ou_nulo,
        "telefone": normalizar_digitos,
        "rg": normalizar_documento,
        "descricao_alergias_medicamentosas": normalizar_texto_livre,
        "descricao_comorbidades": normalizar_texto_livre,
        "descricao_medicamentos_em_uso": normalizar_texto_livre,
    }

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

    @property
    def idade(self) -> int:
        """Idade em anos completos na data de hoje.

        Fica no model, e nao na tela, porque o bloqueio da farmacia depende dela
        (mulher com menos de 55 anos): essa conta nao pode divergir entre camadas.
        """
        hoje = timezone.localdate()
        nascimento = self.data_nascimento
        antes_do_aniversario = (hoje.month, hoje.day) < (nascimento.month, nascimento.day)
        return hoje.year - nascimento.year - int(antes_do_aniversario)


class AtendimentoTriagem(ModeloNormalizado):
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
        ESPECIALISTA_PRIVADO = "ESPECIALISTA_PRIVADO", "Especialista/privado"
        UNIDADE_HOSPITALAR = "UNIDADE_HOSPITALAR", "Unidade hospitalar"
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

    NORMALIZACAO = {"observacoes_iniciais": normalizar_texto_livre}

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


class AvaliacaoClinica(ModeloNormalizado):
    """Consulta médica: anamnese e levantamento da suspeita clínica (SOAP)."""

    id_avaliacao_clinica = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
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

    NORMALIZACAO = {
        "motivo_investigacao_clinica": normalizar_texto_livre,
        "historia_resumida": normalizar_texto_livre,
        "foco_suspeito": normalizar_texto_livre,
    }

    class Meta:
        db_table = "avaliacao_clinica"
        verbose_name = "Avaliação Clínica"
        verbose_name_plural = "Avaliações Clínicas"
        ordering = ("-data_hora_avaliacao_clinica",)

    def __str__(self) -> str:
        data = self.data_hora_avaliacao_clinica
        return f"Avaliação de {self.pessoa.nome_completo} em {data:%d/%m/%Y}"


class Lesao(ModeloNormalizado):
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

    # --- Caracteristicas coletadas no body map (decisao D8) ---
    # O minimundo enumera estes dados, mas o dicionario so previa texto livre em
    # descricao_especifica. Em coluna propria eles viram estatistica epidemiologica.

    class Cor(models.TextChoices):
        HIPOCROMICA = "HIPOCROMICA", "Hipocrômica"
        ERITEMATOSA = "ERITEMATOSA", "Eritematosa"
        ACASTANHADA = "ACASTANHADA", "Acastanhada"
        ERITEMATO_ACASTANHADA = "ERITEMATO_ACASTANHADA", "Eritemato-acastanhada"
        NORMOCROMICA = "NORMOCROMICA", "Normocrômica"

    class Sensibilidade(models.TextChoices):
        PRESERVADA = "PRESERVADA", "Preservada"
        DIMINUIDA = "DIMINUIDA", "Diminuída"
        AUSENTE = "AUSENTE", "Ausente"
        NAO_TESTADA = "NAO_TESTADA", "Não testada"

    cor_lesao = models.CharField("cor da lesão", max_length=30, choices=Cor.choices, blank=True)
    prurido = models.BooleanField("prurido", default=False)
    perda_pelos = models.BooleanField("perda de pelos", default=False)
    sensibilidade_termica = models.CharField(
        "sensibilidade térmica",
        max_length=20,
        choices=Sensibilidade.choices,
        default=Sensibilidade.NAO_TESTADA,
    )
    sensibilidade_dolorosa = models.CharField(
        "sensibilidade dolorosa",
        max_length=20,
        choices=Sensibilidade.choices,
        default=Sensibilidade.NAO_TESTADA,
    )
    sensibilidade_tatil = models.CharField(
        "sensibilidade tátil",
        max_length=20,
        choices=Sensibilidade.choices,
        default=Sensibilidade.NAO_TESTADA,
    )

    NORMALIZACAO = {
        "regiao_anatomica": normalizar_texto_livre,
        "descricao_especifica": normalizar_texto_livre,
    }

    class Meta:
        db_table = "lesoes"
        verbose_name = "Lesão"
        verbose_name_plural = "Lesões"
        ordering = ("regiao_anatomica",)

    def __str__(self) -> str:
        return f"{self.get_tipo_lesao_display()} em {self.regiao_anatomica}"


class AvaliacaoNeurologica(ModeloNormalizado):
    """Avaliação Neurológica Simplificada (ANS).

    Os quatro mapas usam JSONB (ADR 02) porque a ficha é uma matriz bilateral
    aninhada — nervo por nervo, ponto por ponto — que ficaria hiperfragmentada se
    virasse tabela relacional.

    Os graus de incapacidade ficam nulos até serem calculados: `NULL` significa
    "não avaliado", enquanto `0` é a afirmação clínica de que não há incapacidade.
    Todos os graus — por lado, por segmento, o maior e a soma — são derivados dos
    mapas no `save()`, pelo formulário oficial descrito em `.context/05-ANS.md`.
    """

    class MomentoAvaliacao(models.TextChoices):
        INICIAL = "INICIAL", "Inicial / Diagnóstico"
        RETORNO = "RETORNO", "Retorno"
        ALTA = "ALTA", "Alta"

    id_avaliacao_neurologica = models.UUIDField(
        primary_key=True, default=uuid.uuid4, editable=False
    )
    data_hora_avaliacao_neurologica = models.DateTimeField(
        "data e hora do exame", default=timezone.now
    )
    momento_avaliacao = models.CharField(
        "momento do acompanhamento",
        max_length=50,
        choices=MomentoAvaliacao.choices,
        default=MomentoAvaliacao.INICIAL,
    )

    # --- Grau de Incapacidade Física (GIF): 0, 1 ou 2 ---
    grau_incapacidade_olhos = models.PositiveSmallIntegerField(
        "GIF olhos", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_maos = models.PositiveSmallIntegerField(
        "GIF mãos", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_pes = models.PositiveSmallIntegerField(
        "GIF pés", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_maior = models.PositiveSmallIntegerField(
        "GIF maior", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    # Grau por lado, como na tabela de resultados do formulário: D(a) E(b) olhos,
    # D(c) E(d) mãos, D(e) E(f) pés — e a soma a+b+c+d+e+f.
    grau_incapacidade_olho_direito = models.PositiveSmallIntegerField(
        "GIF olho direito", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_olho_esquerdo = models.PositiveSmallIntegerField(
        "GIF olho esquerdo", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_mao_direita = models.PositiveSmallIntegerField(
        "GIF mão direita", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_mao_esquerda = models.PositiveSmallIntegerField(
        "GIF mão esquerda", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_pe_direito = models.PositiveSmallIntegerField(
        "GIF pé direito", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    grau_incapacidade_pe_esquerdo = models.PositiveSmallIntegerField(
        "GIF pé esquerdo", null=True, blank=True, validators=(MaxValueValidator(2),)
    )
    soma_graus_incapacidade = models.PositiveSmallIntegerField(
        "soma dos graus (a+b+c+d+e+f)",
        null=True,
        blank=True,
        validators=(MaxValueValidator(12),),
    )

    # --- Mapas estruturados (JSONB) — formato em `vigilancia/ans.py` ---
    mapa_rosto_olhos = models.JSONField("mapa do rosto e olhos", default=dict, blank=True)
    mapa_palpacao_nervos = models.JSONField("mapa de palpação dos nervos", default=dict, blank=True)
    mapa_forca_motora = models.JSONField("mapa de força motora", default=dict, blank=True)
    mapa_sensibilidade_monofilamentos = models.JSONField(
        "mapa de sensibilidade por monofilamentos", default=dict, blank=True
    )

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="avaliacoes_neurologicas",
        db_column="id_pessoa",
        verbose_name="paciente avaliado",
    )
    # Assinatura e carimbo do formulário: quem examinou.
    profissional_responsavel = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="avaliacoes_neurologicas",
        null=True,
        blank=True,
        verbose_name="profissional responsável",
    )
    observacoes = models.TextField("observações importantes", blank=True)

    NORMALIZACAO = {"observacoes": normalizar_texto_livre}

    class Meta:
        db_table = "avaliacao_neurologica"
        verbose_name = "Avaliação Neurológica"
        verbose_name_plural = "Avaliações Neurológicas"
        ordering = ("-data_hora_avaliacao_neurologica",)
        constraints = (
            models.CheckConstraint(
                condition=(
                    models.Q(grau_incapacidade_olhos__lte=2)
                    & models.Q(grau_incapacidade_maos__lte=2)
                    & models.Q(grau_incapacidade_pes__lte=2)
                    & models.Q(grau_incapacidade_maior__lte=2)
                ),
                name="ans_grau_incapacidade_entre_0_e_2",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(grau_incapacidade_olho_direito__lte=2)
                    & models.Q(grau_incapacidade_olho_esquerdo__lte=2)
                    & models.Q(grau_incapacidade_mao_direita__lte=2)
                    & models.Q(grau_incapacidade_mao_esquerda__lte=2)
                    & models.Q(grau_incapacidade_pe_direito__lte=2)
                    & models.Q(grau_incapacidade_pe_esquerdo__lte=2)
                    & models.Q(soma_graus_incapacidade__lte=12)
                ),
                name="ans_grau_por_lado_e_soma_validos",
            ),
        )

    def __str__(self) -> str:
        data = self.data_hora_avaliacao_neurologica
        momento = self.get_momento_avaliacao_display()
        return f"ANS ({momento}) de {self.pessoa.nome_completo} em {data:%d/%m/%Y}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Recalcula o GIF a partir dos mapas antes de gravar.

        O grau nunca e digitado: derivar no save e o que impede uma ficha cheia de
        achados conviver com um grau 0 posto por engano. Ver `vigilancia/ans.py`.
        """
        graus = calcular_gif(
            self.mapa_rosto_olhos,
            self.mapa_forca_motora,
            self.mapa_sensibilidade_monofilamentos,
        )
        derivados = {
            "grau_incapacidade_olhos": graus.olhos,
            "grau_incapacidade_maos": graus.maos,
            "grau_incapacidade_pes": graus.pes,
            "grau_incapacidade_maior": graus.maior,
            "grau_incapacidade_olho_direito": graus.olho_direito,
            "grau_incapacidade_olho_esquerdo": graus.olho_esquerdo,
            "grau_incapacidade_mao_direita": graus.mao_direita,
            "grau_incapacidade_mao_esquerda": graus.mao_esquerda,
            "grau_incapacidade_pe_direito": graus.pe_direito,
            "grau_incapacidade_pe_esquerdo": graus.pe_esquerdo,
            "soma_graus_incapacidade": graus.soma,
        }
        for campo, valor in derivados.items():
            setattr(self, campo, valor)
        if "update_fields" in kwargs and kwargs["update_fields"] is not None:
            kwargs["update_fields"] = set(kwargs["update_fields"]) | set(derivados)
        super().save(*args, **kwargs)


class InvestigacaoLaboratorial(models.Model):
    """Exames solicitados e seus resultados (baciloscopia, biópsia, sangue).

    `dados_laudo` guarda em JSONB as taxas e detalhes que variam de exame para
    exame — o índice baciloscópico da baciloscopia não tem o mesmo formato do
    laudo de uma biópsia.
    """

    class TipoExame(models.TextChoices):
        BACILOSCOPIA = "BACILOSCOPIA", "Baciloscopia"
        BIOPSIA = "BIOPSIA", "Biópsia"
        EXAME_SANGUE = "EXAME_SANGUE", "Exame de sangue"
        OUTRO = "OUTRO", "Outro"

    class Status(models.TextChoices):
        SOLICITADO = "SOLICITADO", "Solicitado"
        CONCLUIDO = "CONCLUIDO", "Concluído"
        CANCELADO = "CANCELADO", "Cancelado"

    class ResultadoConclusao(models.TextChoices):
        POSITIVO = "POSITIVO", "Positivo"
        NEGATIVO = "NEGATIVO", "Negativo"
        INCONCLUSIVO = "INCONCLUSIVO", "Inconclusivo"

    id_investigacao_laboratorial = models.UUIDField(
        primary_key=True, default=uuid.uuid4, editable=False
    )
    tipo_exame = models.CharField("tipo de exame", max_length=50, choices=TipoExame.choices)
    status = models.CharField(
        "status do pedido", max_length=50, choices=Status.choices, default=Status.SOLICITADO
    )
    data_solicitacao = models.DateField("data da solicitação", default=timezone.localdate)
    data_resultado = models.DateField("data do resultado", null=True, blank=True)
    resultado_conclusao = models.CharField(
        "conclusão", max_length=100, choices=ResultadoConclusao.choices, blank=True
    )
    dados_laudo = models.JSONField("dados do laudo", default=dict, blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="investigacoes_laboratoriais",
        db_column="id_pessoa",
        verbose_name="paciente investigado",
    )

    class Meta:
        db_table = "investigacao_laboratorial"
        verbose_name = "Investigação Laboratorial"
        verbose_name_plural = "Investigações Laboratoriais"
        ordering = ("-data_solicitacao",)
        indexes = (
            # O dashboard da Tarefa 4.2 sinaliza em amarelo os exames pendentes.
            models.Index(fields=("status",), name="investigacao_status_idx"),
        )

    def __str__(self) -> str:
        return f"{self.get_tipo_exame_display()} de {self.pessoa.nome_completo}"


class ConfirmacaoDiagnostico(ModeloNormalizado):
    """Ficha oficial de notificação (SINAN).

    Marca a virada de "suspeito" para paciente em tratamento ativo. Uma pessoa pode
    ter mais de uma confirmação ao longo da vida: a recidiva após 5 anos gera uma
    notificação nova, e não a edição da antiga.
    """

    class FormaClinica(models.TextChoices):
        INDETERMINADA = "INDETERMINADA", "Indeterminada"
        TUBERCULOIDE = "TUBERCULOIDE", "Tuberculóide"
        DIMORFA = "DIMORFA", "Dimorfa"
        VIRCHOWIANA = "VIRCHOWIANA", "Virchowiana"
        NEURAL_PURA = "NEURAL_PURA", "Neural pura"

    class ClassificacaoOperacional(models.TextChoices):
        PB = "PB", "Paucibacilar"
        MB = "MB", "Multibacilar"

    class EsquemaTerapeutico(models.TextChoices):
        PQT_PB = "PQT_PB", "PQT-PB (6 doses)"
        PQT_MB = "PQT_MB", "PQT-MB (12 doses)"
        PQT_U = "PQT_U", "PQT-U (esquema único)"

    class ClassificacaoEpidemiologica(models.TextChoices):
        CASO_NOVO = "CASO_NOVO", "Caso novo"
        RECIDIVA = "RECIDIVA", "Recidiva"
        TRANSFERENCIA = "TRANSFERENCIA", "Transferência"

    class ModoDeteccao(models.TextChoices):
        ENCAMINHAMENTO = "ENCAMINHAMENTO", "Encaminhamento"
        DEMANDA_ESPONTANEA = "DEMANDA_ESPONTANEA", "Demanda espontânea"
        EXAME_COLETIVIDADE = "EXAME_COLETIVIDADE", "Exame de coletividade"
        EXAME_CONTATOS = "EXAME_CONTATOS", "Exame de contatos"
        OUTRO = "OUTRO", "Outro modo"

    id_confirmacao = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    # Instante do registro. Sem ele, duas notificacoes do mesmo dia nao tem ordem:
    # data_notificacao e data (nao instante) e o UUID nao e cronologico. O desempate
    # cairia no acaso, e um paciente em recidiva podia continuar marcado como
    # pos-alta. Usa default em vez de auto_now_add para a migration nao precisar
    # perguntar um valor para as linhas que ja existem.
    criado_em = models.DateTimeField("registrado em", default=timezone.now, editable=False)
    # Único como o cartão SUS, e nulo até a notificação sair (ver Pessoa.cartao_sus).
    numero_sinan = models.CharField(
        "número SINAN", max_length=50, unique=True, null=True, blank=True
    )
    data_notificacao = models.DateField("data da notificação", default=timezone.localdate)
    forma_clinica = models.CharField("forma clínica", max_length=50, choices=FormaClinica.choices)
    classificacao_operacional = models.CharField(
        "classificação operacional", max_length=10, choices=ClassificacaoOperacional.choices
    )
    esquema_terapeutico = models.CharField(
        "esquema terapêutico", max_length=50, choices=EsquemaTerapeutico.choices
    )
    classificacao_epidemiologica = models.CharField(
        "classificação epidemiológica",
        max_length=50,
        choices=ClassificacaoEpidemiologica.choices,
        default=ClassificacaoEpidemiologica.CASO_NOVO,
    )
    modo_deteccao = models.CharField(
        "modo de detecção", max_length=50, choices=ModoDeteccao.choices
    )
    baciloscopia_diagnostico = models.DecimalField(
        "índice baciloscópico no diagnóstico",
        max_digits=3,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(0), MaxValueValidator(6)),
    )
    baciloscopia_alta = models.DecimalField(
        "índice baciloscópico na alta",
        max_digits=3,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(0), MaxValueValidator(6)),
    )

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="confirmacoes_diagnostico",
        db_column="id_pessoa",
        verbose_name="paciente notificado",
    )

    # --- Encerramento do tratamento (ADR 06) ---
    # Sem data de alta nao ha como iniciar o relogio do controle quinquenal nem
    # como o motor de alertas separar tratamento ativo de encerrado.

    class TipoAlta(models.TextChoices):
        CURA = "CURA", "Cura"
        ABANDONO = "ABANDONO", "Abandono"
        OBITO = "OBITO", "Óbito"
        TRANSFERENCIA = "TRANSFERENCIA", "Transferência"
        ERRO_DIAGNOSTICO = "ERRO_DIAGNOSTICO", "Erro de diagnóstico"

    data_alta = models.DateField("data da alta", null=True, blank=True)
    tipo_alta = models.CharField(
        "tipo de alta", max_length=30, choices=TipoAlta.choices, blank=True
    )

    NORMALIZACAO = {"numero_sinan": normalizar_digitos_ou_nulo}

    class Meta:
        db_table = "confirmacao_diagnostico"
        verbose_name = "Confirmação de Diagnóstico"
        verbose_name_plural = "Confirmações de Diagnóstico"
        ordering = ("-data_notificacao",)
        constraints = (
            models.CheckConstraint(
                condition=(
                    models.Q(data_alta__isnull=True, tipo_alta="")
                    | (models.Q(data_alta__isnull=False) & ~models.Q(tipo_alta=""))
                ),
                name="confirmacao_alta_coerente",
            ),
        )
        indexes = (
            # A Fase 3 varre tratamentos ativos: data_alta nula.
            models.Index(fields=("data_alta",), name="confirmacao_data_alta_idx"),
        )

    def __str__(self) -> str:
        sinan = self.numero_sinan or "sem SINAN"
        return f"{self.pessoa.nome_completo} - {self.classificacao_operacional} ({sinan})"

    @property
    def esta_ativo(self) -> bool:
        """Um tratamento sem data de alta continua em curso."""
        return self.data_alta is None


class RegistroDose(ModeloNormalizado):
    """Visita mensal do paciente para tomar a Poliquimioterapia (PQT).

    É a batida do relógio de 28 dias: a ausência de um registro novo dentro da
    janela é o que dispara o alerta de abandono da Fase 3.
    """

    id_registro_dose = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    data_visita = models.DateField("data da visita", default=timezone.localdate)
    numero_dose = models.PositiveSmallIntegerField(
        "número da dose", validators=(MinValueValidator(1), MaxValueValidator(12))
    )
    peso_atual = models.DecimalField(
        "peso atual (kg)", max_digits=5, decimal_places=2, null=True, blank=True
    )
    # Texto livre por ora: a lista oficial de cartelas (PQT-U x PQT clássico) ainda
    # depende de confirmação com a equipe.
    tipo_cartela = models.CharField("tipo de cartela", max_length=50, blank=True)
    presenca_reacao_adversa = models.BooleanField("houve reação adversa", default=False)
    conduta_medica = models.TextField("conduta médica", blank=True)

    confirmacao = models.ForeignKey(
        ConfirmacaoDiagnostico,
        on_delete=models.PROTECT,
        related_name="doses",
        db_column="id_confirmacao",
        verbose_name="tratamento",
    )

    # --- Divisao supervisionada x domiciliar (ADR 06) ---
    # O minimundo separa a dose tomada na clinica sob observacao do restante da
    # cartela levado para casa; o dicionario nao tinha onde registrar a diferenca.
    dose_supervisionada_tomada = models.BooleanField(
        "dose supervisionada tomada na unidade", default=False
    )
    doses_domiciliares_entregues = models.PositiveSmallIntegerField(
        "doses domiciliares entregues", default=0
    )

    NORMALIZACAO = {
        "tipo_cartela": normalizar_texto_livre,
        "conduta_medica": normalizar_texto_livre,
    }

    class Meta:
        db_table = "registro_doses"
        verbose_name = "Registro de Dose"
        verbose_name_plural = "Registros de Doses"
        ordering = ("confirmacao", "numero_dose")
        constraints = (
            models.UniqueConstraint(
                fields=("confirmacao", "numero_dose"),
                name="registro_dose_unica_por_tratamento",
            ),
            models.CheckConstraint(
                condition=models.Q(numero_dose__gte=1) & models.Q(numero_dose__lte=12),
                name="registro_dose_numero_entre_1_e_12",
            ),
        )
        indexes = (
            # O motor de alertas da Fase 3 varre a última visita de cada tratamento.
            models.Index(fields=("-data_visita",), name="registro_dose_data_visita_idx"),
        )

    def __str__(self) -> str:
        return f"Dose {self.numero_dose} de {self.confirmacao.pessoa.nome_completo}"


class MonitoramentoContato(ModeloNormalizado):
    """Acompanhamento preventivo anual do contato com teste rápido reagente.

    `apresentou_sintomas` é o gatilho que devolve o contato para a triagem: só o
    sintoma clínico o converte em paciente ativo, nunca o teste reagente sozinho.
    """

    class MesAcompanhamento(models.IntegerChoices):
        MES_0 = 0, "0 meses"
        MES_3 = 3, "3 meses"
        MES_6 = 6, "6 meses"
        MES_12 = 12, "12 meses"

    id_monitoramento = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    data_avaliacao = models.DateField("data da avaliação", default=timezone.localdate)
    mes_acompanhamento = models.PositiveSmallIntegerField(
        "mês de acompanhamento", choices=MesAcompanhamento.choices
    )
    apresentou_sintomas = models.BooleanField("apresentou sintomas", default=False)
    conduta = models.TextField("conduta", blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="monitoramentos",
        db_column="id_pessoa",
        verbose_name="contato monitorado",
    )

    NORMALIZACAO = {"conduta": normalizar_texto_livre}

    class Meta:
        db_table = "monitoramento_contato"
        verbose_name = "Monitoramento de Contato"
        verbose_name_plural = "Monitoramentos de Contato"
        ordering = ("-data_avaliacao",)
        indexes = (
            models.Index(fields=("apresentou_sintomas",), name="monitoramento_sintomas_idx"),
        )

    def __str__(self) -> str:
        return f"Monitoramento {self.mes_acompanhamento}m de {self.pessoa.nome_completo}"


class PossuiContato(models.Model):
    """Rastreio familiar: tabela associativa N:M auto-relacionada em `Pessoa`.

    O ponto delicado do modelo. As duas pontas apontam para a mesma tabela — o
    paciente índice e o contato são ambos `Pessoa` — o que permite que um contato
    vire paciente sem cadastro novo, preservando todo o histórico de vigilância.

    Duas travas de banco protegem a relação: o par é único (não se cadastra o mesmo
    contato duas vezes para o mesmo paciente) e ninguém pode ser contato de si mesmo.
    """

    class GrauParentesco(models.TextChoices):
        CONJUGE = "CONJUGE", "Cônjuge / companheiro(a)"
        FILHO = "FILHO", "Filho(a)"
        PAI = "PAI", "Pai"
        MAE = "MAE", "Mãe"
        IRMAO = "IRMAO", "Irmão / irmã"
        AVO = "AVO", "Avô / avó"
        NETO = "NETO", "Neto(a)"
        OUTRO_FAMILIAR = "OUTRO_FAMILIAR", "Outro familiar"
        SEM_PARENTESCO = "SEM_PARENTESCO", "Sem parentesco"

    class TipoContato(models.TextChoices):
        DOMICILIAR = "DOMICILIAR", "Domiciliar"
        SOCIAL = "SOCIAL", "Social"

    class ResultadoTesteRapido(models.TextChoices):
        REAGENTE = "REAGENTE", "Reagente"
        NAO_REAGENTE = "NAO_REAGENTE", "Não reagente"
        INCONCLUSIVO = "INCONCLUSIVO", "Inconclusivo"

    class DesfechoConduta(models.TextChoices):
        BCG_VP = "BCG_VP", "Vacinação BCG-ID + VP"
        BCG_VA = "BCG_VA", "Vacinação BCG-ID + VA"
        AVALIACAO_MEDICA = "AVALIACAO_MEDICA", "Encaminhar para avaliação médica"
        OUTROS = "OUTROS", "Outros"
        # Valores históricos continuam legíveis nos registros anteriores.
        VACINACAO_BCG = "VACINACAO_BCG", "Vacinação BCG"
        VIGILANCIA_ATIVA = "VIGILANCIA_ATIVA", "Vigilância ativa"
        ENCAMINHADO_TRIAGEM = "ENCAMINHADO_TRIAGEM", "Encaminhado para triagem"
        SEM_ALTERACAO = "SEM_ALTERACAO", "Sem alteração"

    # PK própria em vez da chave composta do dicionário: a unicidade do par fica
    # garantida pela UniqueConstraint abaixo, e uma PK de coluna única mantém a
    # entidade roteável pelo DRF na Fase 2.
    id_possui_contato = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    paciente_indice = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="contatos_rastreados",
        db_column="id_paciente_indice",
        verbose_name="paciente índice",
    )
    contato = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="vinculos_como_contato",
        db_column="id_contato",
        verbose_name="contato",
    )

    grau_parentesco = models.CharField(
        "grau de parentesco", max_length=50, choices=GrauParentesco.choices
    )
    tipo_contato = models.CharField(
        "tipo de contato",
        max_length=50,
        choices=TipoContato.choices,
        default=TipoContato.DOMICILIAR,
    )
    data_teste_rapido = models.DateField("data do teste rápido", null=True, blank=True)
    resultado_teste_rapido = models.CharField(
        "resultado do teste rápido",
        max_length=20,
        choices=ResultadoTesteRapido.choices,
        blank=True,
    )
    desfecho_conduta = models.CharField(
        "desfecho / conduta", max_length=50, choices=DesfechoConduta.choices, blank=True
    )
    conduta_outra = models.TextField("outra conduta", blank=True)

    class Meta:
        db_table = "possui_contato"
        verbose_name = "Vínculo de Contato"
        verbose_name_plural = "Vínculos de Contato"
        ordering = ("paciente_indice", "contato")
        constraints = (
            models.UniqueConstraint(
                fields=("paciente_indice", "contato"), name="possui_contato_par_unico"
            ),
            models.CheckConstraint(
                condition=~models.Q(paciente_indice=models.F("contato")),
                name="possui_contato_nao_e_de_si_mesmo",
            ),
        )

    def __str__(self) -> str:
        parentesco = self.get_grau_parentesco_display().lower()
        indice = self.paciente_indice.nome_completo
        return f"{self.contato.nome_completo} e {parentesco} de {indice}"


class ValidacaoPlanejamentoFamiliar(ModeloNormalizado):
    """Validação mensal da enfermagem que libera a dispensação da farmácia (ADR 06).

    Esta é a entidade que sustenta o requisito mais crítico do sistema. Existe um
    desvio físico no ambulatório em que a paciente sai do médico direto para a
    farmácia, pulando a enfermagem. Sem um registro consultável de que o Beta hCG
    do mês deu negativo e de que o anticoncepcional foi aplicado, a tela da
    farmácia não tem como travar a entrega de medicamento teratogênico — e o
    desvio continua acontecendo dentro do software.

    O dicionário de dados não previa onde guardar isso; ver ADR 06 em DECISOES.md.
    """

    class ResultadoBetaHcg(models.TextChoices):
        NEGATIVO = "NEGATIVO", "Negativo"
        POSITIVO = "POSITIVO", "Positivo"
        NAO_REALIZADO = "NAO_REALIZADO", "Não realizado"

    id_validacao = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)

    # Sempre normalizado para o dia 1 (ver save): a validação vale por mês de
    # competência. As datas do exame e da aplicação ficam guardadas à parte, para
    # o caso de a equipe preferir depois uma regra de 30 dias corridos.
    mes_referencia = models.DateField("mês de referência")

    data_beta_hcg = models.DateField("data do Beta hCG", null=True, blank=True)
    resultado_beta_hcg = models.CharField(
        "resultado do Beta hCG", max_length=20, choices=ResultadoBetaHcg.choices, blank=True
    )
    data_anticoncepcional = models.DateField(
        "data da aplicação do anticoncepcional", null=True, blank=True
    )
    metodo_anticoncepcional = models.CharField(
        "método anticoncepcional", max_length=100, blank=True
    )
    observacoes = models.TextField("observações", blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="validacoes_planejamento_familiar",
        db_column="id_pessoa",
        verbose_name="paciente",
    )
    profissional_responsavel = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="validacoes_planejamento_familiar",
        null=True,
        blank=True,
        verbose_name="profissional de enfermagem responsável",
    )

    NORMALIZACAO = {"observacoes": normalizar_texto_livre}

    class Meta:
        db_table = "validacao_planejamento_familiar"
        verbose_name = "Validação de Planejamento Familiar"
        verbose_name_plural = "Validações de Planejamento Familiar"
        ordering = ("-mes_referencia",)
        constraints = (
            models.UniqueConstraint(
                fields=("pessoa", "mes_referencia"),
                name="validacao_planejamento_unica_por_mes",
            ),
        )

    def __str__(self) -> str:
        situacao = "libera" if self.libera_dispensacao else "bloqueia"
        return f"{self.pessoa.nome_completo} - {self.mes_referencia:%m/%Y} ({situacao})"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Normaliza o mês de referência para o dia 1 antes de gravar."""
        self.mes_referencia = self.mes_referencia.replace(day=1)
        super().save(*args, **kwargs)

    @property
    def libera_dispensacao(self) -> bool:
        """Indica se esta validação autoriza a farmácia a entregar no mês.

        Exige as duas condições da regra: Beta hCG **negativo** e anticoncepcional
        efetivamente aplicado. Faltando qualquer uma, a farmácia permanece travada.
        """
        return (
            self.resultado_beta_hcg == self.ResultadoBetaHcg.NEGATIVO
            and self.data_anticoncepcional is not None
        )


class ReacaoHansenica(ModeloNormalizado):
    """Reação hansênica: inflamação tratada em paralelo à PQT (ADR 06).

    Distingue Tratamento de Reação (sintomas em até 5 anos após a alta) de Recidiva
    (após 5 anos, o que exige notificação SINAN nova).

    É também a origem do bloqueio da farmácia: a reação Tipo 2 costuma ser tratada
    com talidomida, teratogênica.
    """

    class TipoReacao(models.TextChoices):
        TIPO_1 = "TIPO_1", "Tipo 1 (reação reversa)"
        TIPO_2 = "TIPO_2", "Tipo 2 (eritema nodoso hansênico)"
        TIPOS_1_E_2 = "TIPOS_1_E_2", "Tipos 1 e 2"

    class Classificacao(models.TextChoices):
        TRATAMENTO_REACAO = "TRATAMENTO_REACAO", "Tratamento de reação (até 5 anos)"
        RECIDIVA = "RECIDIVA", "Recidiva (após 5 anos, novo SINAN)"

    class Medicacao(models.TextChoices):
        PREDNISONA = "PREDNISONA", "Prednisona"
        TALIDOMIDA = "TALIDOMIDA", "Talidomida"
        CLOFAZIMINA = "CLOFAZIMINA", "Clofazimina"
        OUTRA = "OUTRA", "Outra"

    #: Medicações teratogênicas que travam a dispensação para mulher em idade fértil.
    MEDICACOES_TERATOGENICAS = frozenset({Medicacao.TALIDOMIDA})

    id_reacao = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tipo_reacao = models.CharField("tipo de reação", max_length=20, choices=TipoReacao.choices)
    classificacao = models.CharField(
        "classificação",
        max_length=30,
        choices=Classificacao.choices,
        default=Classificacao.TRATAMENTO_REACAO,
    )
    data_inicio = models.DateField("início da reação", default=timezone.localdate)
    data_fim = models.DateField("fim da reação", null=True, blank=True)
    medicacao = models.CharField(
        "medicação utilizada", max_length=20, choices=Medicacao.choices, blank=True
    )
    medicacao_outra = models.TextField("outra medicação", blank=True)
    conduta = models.TextField("conduta", blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="reacoes_hansenicas",
        db_column="id_pessoa",
        verbose_name="paciente",
    )
    confirmacao = models.ForeignKey(
        "ConfirmacaoDiagnostico",
        on_delete=models.PROTECT,
        related_name="reacoes",
        db_column="id_confirmacao",
        null=True,
        blank=True,
        verbose_name="tratamento de origem",
    )

    NORMALIZACAO = {"conduta": normalizar_texto_livre, "medicacao_outra": normalizar_texto_livre}

    class Meta:
        db_table = "reacao_hansenica"
        verbose_name = "Reação Hansênica"
        verbose_name_plural = "Reações Hansênicas"
        ordering = ("-data_inicio",)
        indexes = (
            models.Index(fields=("medicacao", "data_fim"), name="reacao_medicacao_ativa_idx"),
        )

    def __str__(self) -> str:
        return f"{self.get_tipo_reacao_display()} - {self.pessoa.nome_completo}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Classifica reacao ou recidiva pela distancia ate a ultima cura.

        Derivada e nao digitada: a distincao decide se o caso gera notificacao SINAN
        nova, e um valor escolhido a mao poderia contradizer as datas da propria ficha.
        Ver `vigilancia/regras.py::classificar_reacao`.
        """
        from vigilancia.regras import classificar_reacao

        self.classificacao = classificar_reacao(self.pessoa, self.data_inicio)
        super().save(*args, **kwargs)

    @property
    def esta_ativa(self) -> bool:
        """Uma reação sem data de fim segue em tratamento."""
        return self.data_fim is None

    @property
    def usa_medicamento_teratogenico(self) -> bool:
        """Indica se a medicação em uso exige o bloqueio de planejamento familiar."""
        return self.medicacao in self.MEDICACOES_TERATOGENICAS


class DispensacaoReacao(ModeloNormalizado):
    """Entrega de medicação de uma reação, independente das doses de PQT."""

    id_dispensacao = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reacao = models.ForeignKey(
        ReacaoHansenica, on_delete=models.PROTECT, related_name="dispensacoes"
    )
    data_dispensacao = models.DateField("data da dispensação", default=timezone.localdate)
    medicacao = models.CharField(
        "medicação dispensada", max_length=20, choices=ReacaoHansenica.Medicacao.choices
    )
    medicacao_outra = models.TextField("outra medicação", blank=True)
    quantidade = models.PositiveIntegerField(
        "quantidade de unidades", validators=(MinValueValidator(1),)
    )
    observacoes = models.TextField("observações", blank=True)

    NORMALIZACAO = {
        "observacoes": normalizar_texto_livre,
        "medicacao_outra": normalizar_texto_livre,
    }

    class Meta:
        db_table = "dispensacao_reacao"
        verbose_name = "Dispensação de reação"
        verbose_name_plural = "Dispensações de reação"
        ordering = ("-data_dispensacao", "id_dispensacao")

    def __str__(self) -> str:
        return f"{self.get_medicacao_display()} - {self.reacao.pessoa}"


class AcompanhamentoPosAlta(ModeloNormalizado):
    """Controle quinquenal: acompanhamento anual por 5 anos após a cura (ADR 06).

    Existe para detectar falência terapêutica em pacientes que tiveram baciloscopia
    positiva. O relógio começa na `data_alta` da confirmação de diagnóstico.
    """

    class ResultadoBaciloscopia(models.TextChoices):
        POSITIVA = "POSITIVA", "Positiva"
        NEGATIVA = "NEGATIVA", "Negativa"
        NAO_REALIZADA = "NAO_REALIZADA", "Não realizada"

    id_acompanhamento = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ano_acompanhamento = models.PositiveSmallIntegerField(
        "ano de acompanhamento", validators=(MinValueValidator(1),)
    )
    data_avaliacao = models.DateField("data da avaliação", default=timezone.localdate)
    resultado_baciloscopia = models.CharField(
        "resultado da baciloscopia",
        max_length=20,
        choices=ResultadoBaciloscopia.choices,
        blank=True,
    )
    indice_baciloscopico = models.DecimalField(
        "índice baciloscópico",
        max_digits=3,
        decimal_places=2,
        null=True,
        blank=True,
        validators=(MinValueValidator(0), MaxValueValidator(6)),
    )
    suspeita_falencia = models.BooleanField("suspeita de falência terapêutica", default=False)
    conduta = models.TextField("conduta", blank=True)

    confirmacao = models.ForeignKey(
        "ConfirmacaoDiagnostico",
        on_delete=models.PROTECT,
        related_name="acompanhamentos_pos_alta",
        db_column="id_confirmacao",
        verbose_name="tratamento encerrado",
    )

    NORMALIZACAO = {"conduta": normalizar_texto_livre}

    class Meta:
        db_table = "acompanhamento_pos_alta"
        verbose_name = "Acompanhamento Pós-Alta"
        verbose_name_plural = "Acompanhamentos Pós-Alta"
        ordering = ("confirmacao", "ano_acompanhamento")
        constraints = (
            models.UniqueConstraint(
                fields=("confirmacao", "ano_acompanhamento"),
                name="pos_alta_unico_por_ano",
            ),
            models.CheckConstraint(
                condition=models.Q(ano_acompanhamento__gte=1),
                name="pos_alta_ano_positivo",
            ),
        )
        indexes = (models.Index(fields=("suspeita_falencia",), name="pos_alta_falencia_idx"),)

    def __str__(self) -> str:
        return f"Ano {self.ano_acompanhamento} pós-alta de {self.confirmacao.pessoa.nome_completo}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        if self.indice_baciloscopico is not None:
            self.resultado_baciloscopia = (
                self.ResultadoBaciloscopia.POSITIVA
                if self.indice_baciloscopico > 0
                else self.ResultadoBaciloscopia.NEGATIVA
            )
        super().save(*args, **kwargs)


class AtendimentoMultidisciplinar(ModeloNormalizado):
    """Abas de Serviço Social, Fisioterapia e Psicologia (ADR 06).

    Um único prontuário unificado: cada especialidade grava seu atendimento na mesma
    `Pessoa`, em vez de manter fichas paralelas. Os campos variam muito de uma
    especialidade para outra (renda per capita e NIS no Serviço Social, amplitude
    articular na Fisioterapia), então o conteúdo específico fica em JSONB.
    """

    class Especialidade(models.TextChoices):
        SERVICO_SOCIAL = "SERVICO_SOCIAL", "Serviço Social"
        FISIOTERAPIA = "FISIOTERAPIA", "Fisioterapia"
        PSICOLOGIA = "PSICOLOGIA", "Psicologia"
        AVALIACAO_MEDICA = "AVALIACAO_MEDICA", "Avaliação médica"
        TECNICO_ENFERMAGEM = "TECNICO_ENFERMAGEM", "Técnico de enfermagem"

    id_atendimento = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    especialidade = models.CharField("especialidade", max_length=30, choices=Especialidade.choices)
    data_atendimento = models.DateField("data do atendimento", default=timezone.localdate)
    dados_atendimento = models.JSONField("dados do atendimento", default=dict, blank=True)
    evolucao = models.TextField("evolução", blank=True)

    pessoa = models.ForeignKey(
        Pessoa,
        on_delete=models.PROTECT,
        related_name="atendimentos_multidisciplinares",
        db_column="id_pessoa",
        verbose_name="paciente",
    )
    profissional_responsavel = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="atendimentos_multidisciplinares",
        null=True,
        blank=True,
        verbose_name="profissional responsável",
    )

    NORMALIZACAO = {"evolucao": normalizar_texto_livre}

    class Meta:
        db_table = "atendimento_multidisciplinar"
        verbose_name = "Atendimento Multidisciplinar"
        verbose_name_plural = "Atendimentos Multidisciplinares"
        ordering = ("-data_atendimento",)
        indexes = (models.Index(fields=("especialidade",), name="multidisciplinar_espec_idx"),)

    def __str__(self) -> str:
        return f"{self.get_especialidade_display()} - {self.pessoa.nome_completo}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Recalcula os campos derivados da ficha antes de gravar.

        Mesmo princípio do GIF: valor derivado nao pode contradizer os dados que estao
        ao lado dele na mesma ficha. Ver `vigilancia/multidisciplinar.py`.
        """
        self.dados_atendimento = calcular_derivados(self.especialidade, self.dados_atendimento)
        super().save(*args, **kwargs)


# --- Homologação (ADR 08) ---------------------------------------------------
# Os dois modelos abaixo vivem só no banco `default`, qualquer que seja o banco do
# testador que os gerou (`vigilancia/routers.py`): é o painel único em que o
# desenvolvedor lê o que veio de todos os bancos. Nenhuma ficha clínica aponta
# para eles.


class FeedbackTeste(ModeloNormalizado):
    """Relato de um testador da homologação, enviado pelo botão flutuante da tela.

    O testador escolhe o tipo e escreve a mensagem; a tela anexa a rota em que ele
    estava. Usuário e banco são preenchidos pelo servidor, nunca pelo cliente.
    """

    class Tipo(models.TextChoices):
        ERRO = "ERRO", "Erro"
        SUGESTAO = "SUGESTAO", "Sugestão"
        DUVIDA = "DUVIDA", "Dúvida"

    id_feedback = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    tipo = models.CharField("tipo", max_length=10, choices=Tipo.choices)
    mensagem = models.TextField("mensagem")
    rota_atual = models.CharField("tela", max_length=300)
    # Nome do alias, não chave estrangeira: o banco é configuração, não tabela.
    banco = models.CharField("banco de testes", max_length=63)
    criado_em = models.DateTimeField("enviado em", auto_now_add=True)
    resolvido = models.BooleanField("resolvido", default=False)

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="feedbacks_teste",
        verbose_name="testador",
    )

    NORMALIZACAO = {"mensagem": normalizar_texto_livre}

    class Meta:
        db_table = "feedback_teste"
        verbose_name = "Feedback de Teste"
        verbose_name_plural = "Feedbacks de Teste"
        ordering = ("-criado_em",)

    def __str__(self) -> str:
        return f"{self.get_tipo_display()} de {self.usuario} em {self.rota_atual}"


class RegistroAuditoria(models.Model):
    """Trilha de quem criou, alterou ou apagou registros clínicos na homologação.

    Gravada pelos signals de `vigilancia/signals.py`, só para ações de usuário
    autenticado. `detalhes` guarda o retrato dos campos do registro naquele momento.
    """

    class Acao(models.TextChoices):
        CREATED = "CREATED", "Criação"
        UPDATED = "UPDATED", "Alteração"
        DELETED = "DELETED", "Exclusão"

    id_registro_auditoria = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    acao = models.CharField("ação", max_length=10, choices=Acao.choices)
    modelo = models.CharField("modelo", max_length=100)
    # Texto, e não UUID: a trilha guarda o id de qualquer modelo, seja qual for o tipo.
    id_registro = models.CharField("id do registro", max_length=64)
    detalhes = models.JSONField("detalhes", default=dict, blank=True)
    banco = models.CharField("banco", max_length=63)
    criado_em = models.DateTimeField("registrado em", auto_now_add=True)

    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="registros_auditoria",
        null=True,
        blank=True,
        verbose_name="usuário",
    )

    class Meta:
        db_table = "registro_auditoria"
        verbose_name = "Registro de Auditoria"
        verbose_name_plural = "Registros de Auditoria"
        ordering = ("-criado_em",)
        indexes = (models.Index(fields=("modelo", "id_registro"), name="auditoria_registro_idx"),)

    def __str__(self) -> str:
        return f"{self.get_acao_display()} de {self.modelo} {self.id_registro}"
