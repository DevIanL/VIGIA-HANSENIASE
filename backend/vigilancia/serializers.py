"""Serializers da API do VigiaHanseníase.

Traduzem os models da Fase 1 para o contrato JSON que o frontend consome.

Os campos são declarados um a um, e não via `fields = "__all__"`, de propósito: em
sistema de dado clínico a superfície exposta pela API precisa ser uma decisão
consciente, nunca o efeito colateral de alguém acrescentar uma coluna no model.

As `ReadOnlyField` expõem as propriedades calculadas no backend (`libera_dispensacao`,
`esta_ativo`, `usa_medicamento_teratogenico`). Elas carregam regra clínica e o
frontend deve lê-las prontas, jamais recalculá-las por conta própria.
"""

from __future__ import annotations

from typing import Any, TypeVar

from django.db import models
from rest_framework import serializers

from vigilancia import normalizacao
from vigilancia.ans import comparar_soma
from vigilancia.indicadores import proxima_baciloscopia
from vigilancia.models import (
    AcompanhamentoPosAlta,
    AtendimentoMultidisciplinar,
    AtendimentoTriagem,
    AvaliacaoClinica,
    AvaliacaoNeurologica,
    ConfirmacaoDiagnostico,
    DispensacaoReacao,
    FeedbackTeste,
    InvestigacaoLaboratorial,
    Lesao,
    MonitoramentoContato,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
    RegistroDose,
    UnidadeSaude,
    ValidacaoPlanejamentoFamiliar,
)

_M = TypeVar("_M", bound=models.Model)


class SerializerNormalizado(serializers.ModelSerializer[_M]):
    """Normaliza a entrada com o mapa `NORMALIZACAO` do model **antes** de validar.

    O `save()` do model já normaliza, mas chega tarde para a validação: o cartão SUS
    "898 0012 3456 7890" seria recusado pela regex dos 15 dígitos, e a checagem de
    unicidade compararia a forma com espaços, deixando passar um cadastro duplicado.
    """

    def to_internal_value(self, data: Any) -> Any:
        mapa = getattr(self.Meta.model, "NORMALIZACAO", {})
        if mapa and hasattr(data, "copy"):
            data = data.copy()  # QueryDict chega imutável
            normalizacao.aplicar(mapa, data)
        return super().to_internal_value(data)

    def get_fields(self) -> dict[str, Any]:
        campos = super().get_fields()
        filtros = {
            Pessoa: "arquivado_em__isnull",
            ConfirmacaoDiagnostico: "pessoa__arquivado_em__isnull",
            AvaliacaoClinica: "pessoa__arquivado_em__isnull",
            ReacaoHansenica: "pessoa__arquivado_em__isnull",
        }
        for campo in campos.values():
            if isinstance(campo, serializers.PrimaryKeyRelatedField) and campo.queryset is not None:
                filtro = filtros.get(campo.queryset.model)
                if filtro:
                    campo.queryset = campo.queryset.filter(**{filtro: True})
        return campos


class UnidadeSaudeSerializer(SerializerNormalizado[UnidadeSaude]):
    """Unidade de saúde de referência para a territorialização."""

    class Meta:
        model = UnidadeSaude
        fields = ("id_unidade", "nome_unidade", "bairro")


class PessoaSerializer(SerializerNormalizado[Pessoa]):
    """Cadastro central. `idade` vem calculada porque o bloqueio da farmácia
    depende dela (mulher com menos de 55 anos) e essa conta não pode divergir
    entre backend e frontend."""

    idade = serializers.ReadOnlyField()
    unidade_nome = serializers.CharField(source="unidade.nome_unidade", read_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs.get("cpf", getattr(self.instance, "cpf", None)):
            raise serializers.ValidationError({"cpf": "Informe o CPF."})
        for campo in ("alergias_medicamentosas", "comorbidades", "medicamentos_em_uso"):
            descricao = f"descricao_{campo}"
            resposta = attrs.get(campo, getattr(self.instance, campo, None))
            detalhe = attrs.get(descricao, getattr(self.instance, descricao, ""))
            if resposta is True and not detalhe:
                raise serializers.ValidationError({descricao: "Informe a descrição."})
            if resposta is not True and (campo in attrs or descricao in attrs):
                attrs[descricao] = ""
        return attrs

    class Meta:
        model = Pessoa
        extra_kwargs = {"cpf": {"required": True, "allow_null": False, "allow_blank": False}}
        fields: tuple[str, ...] = (
            "id_pessoa",
            "nome_completo",
            "data_nascimento",
            "idade",
            "cartao_sus",
            "cpf",
            "rg",
            "telefone",
            "sexo",
            "nome_mae",
            "nome_pai",
            "alergias_medicamentosas",
            "descricao_alergias_medicamentosas",
            "comorbidades",
            "descricao_comorbidades",
            "medicamentos_em_uso",
            "descricao_medicamentos_em_uso",
            "estado_civil",
            "cor",
            "escolaridade",
            "endereco",
            "bairro",
            "municipio",
            "ponto_referencia",
            "status_geral",
            "gestante",
            "trimestre_gestacao",
            "acs_referencia",
            "unidade",
            "unidade_nome",
        )


class AtendimentoTriagemSerializer(SerializerNormalizado[AtendimentoTriagem]):
    """Registro da recepção. O desfecho `DESCARTADO` encerra a jornada clínica sem
    apagar o registro, que continua alimentando as estatísticas do serviço."""

    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)

    class Meta:
        model = AtendimentoTriagem
        fields = (
            "id_triagem",
            "data_hora_atendimento",
            "origem_encaminhamento",
            "desfecho",
            "observacoes_iniciais",
            "pessoa",
            "pessoa_nome",
        )


class LesaoSerializer(SerializerNormalizado[Lesao]):
    """Marcação do body map. As coordenadas são normalizadas (0.0 a 1.0) para o
    desenho sobreviver ao redimensionamento do canvas."""

    class Meta:
        model = Lesao
        fields = (
            "id_lesao",
            "coordenada_x",
            "coordenada_y",
            "regiao_anatomica",
            "tipo_lesao",
            "cor_lesao",
            "prurido",
            "perda_pelos",
            "sensibilidade_termica",
            "sensibilidade_dolorosa",
            "sensibilidade_tatil",
            "descricao_especifica",
            "avaliacao_clinica",
        )


class AvaliacaoClinicaSerializer(SerializerNormalizado[AvaliacaoClinica]):
    """Consulta médica com as lesões aninhadas apenas para leitura.

    A gravação de lesão é feita pelo endpoint próprio de `Lesao`: escrita aninhada
    exigiria `create`/`update` customizados e tornaria o salvamento parcial do body
    map mais difícil de controlar.
    """

    lesoes = LesaoSerializer(many=True, read_only=True)
    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)

    class Meta:
        model = AvaliacaoClinica
        fields = (
            "id_avaliacao_clinica",
            "data_hora_avaliacao_clinica",
            "motivo_investigacao_clinica",
            "tempo_doenca_meses",
            "historia_resumida",
            "foco_suspeito",
            "pessoa",
            "pessoa_nome",
            "lesoes",
        )


class AvaliacaoNeurologicaSerializer(SerializerNormalizado[AvaliacaoNeurologica]):
    """Avaliação Neurológica Simplificada. Os quatro mapas trafegam como objetos
    JSON aninhados, exatamente como estão gravados em JSONB."""

    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)
    profissional_nome = serializers.CharField(
        source="profissional_responsavel.username", read_only=True
    )
    # PIOROU / MELHOROU / IGUAL em relação à ANS anterior; a soma anterior vem anotada
    # pelo ViewSet. Fora dele (ex.: resposta de um POST) a comparação fica nula.
    evolucao_soma = serializers.SerializerMethodField()

    def get_evolucao_soma(self, obj: AvaliacaoNeurologica) -> str | None:
        return comparar_soma(obj.soma_graus_incapacidade, getattr(obj, "soma_anterior", None))

    class Meta:
        model = AvaliacaoNeurologica
        fields = (
            "id_avaliacao_neurologica",
            "data_hora_avaliacao_neurologica",
            "momento_avaliacao",
            "grau_incapacidade_olhos",
            "grau_incapacidade_maos",
            "grau_incapacidade_pes",
            "grau_incapacidade_maior",
            "grau_incapacidade_olho_direito",
            "grau_incapacidade_olho_esquerdo",
            "grau_incapacidade_mao_direita",
            "grau_incapacidade_mao_esquerda",
            "grau_incapacidade_pe_direito",
            "grau_incapacidade_pe_esquerdo",
            "soma_graus_incapacidade",
            "evolucao_soma",
            "mapa_rosto_olhos",
            "mapa_palpacao_nervos",
            "mapa_forca_motora",
            "mapa_sensibilidade_monofilamentos",
            "observacoes",
            "pessoa",
            "pessoa_nome",
            "profissional_responsavel",
            "profissional_nome",
        )
        # Derivados dos mapas em AvaliacaoNeurologica.save(); enviar pela API seria
        # abrir caminho para o grau divergir dos achados.
        read_only_fields = (
            "grau_incapacidade_olhos",
            "grau_incapacidade_maos",
            "grau_incapacidade_pes",
            "grau_incapacidade_maior",
            "grau_incapacidade_olho_direito",
            "grau_incapacidade_olho_esquerdo",
            "grau_incapacidade_mao_direita",
            "grau_incapacidade_mao_esquerda",
            "grau_incapacidade_pe_direito",
            "grau_incapacidade_pe_esquerdo",
            "soma_graus_incapacidade",
        )


class InvestigacaoLaboratorialSerializer(SerializerNormalizado[InvestigacaoLaboratorial]):
    """Exames solicitados e seus laudos."""

    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)

    class Meta:
        model = InvestigacaoLaboratorial
        fields = (
            "id_investigacao_laboratorial",
            "tipo_exame",
            "status",
            "data_solicitacao",
            "data_resultado",
            "resultado_conclusao",
            "dados_laudo",
            "pessoa",
            "pessoa_nome",
        )


class ConfirmacaoDiagnosticoSerializer(SerializerNormalizado[ConfirmacaoDiagnostico]):
    """Ficha SINAN. `esta_ativo` distingue tratamento em curso de encerrado — é o
    filtro que o motor de alertas da Fase 3 usa."""

    esta_ativo = serializers.ReadOnlyField()
    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)
    proxima_baciloscopia = serializers.SerializerMethodField()

    def get_proxima_baciloscopia(self, obj: ConfirmacaoDiagnostico) -> str | None:
        data = proxima_baciloscopia(obj)
        return data.isoformat() if data is not None else None

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        """Alta exige data e tipo juntos.

        O banco já garante isso com uma CheckConstraint, mas o IntegrityError chega ao
        cliente como erro 500 — que ele não consegue distinguir de uma falha do
        servidor. Validar aqui devolve 400 apontando o campo que falta.
        """
        atual = self.instance
        data_alta = attrs.get("data_alta", getattr(atual, "data_alta", None))
        tipo_alta = attrs.get("tipo_alta", getattr(atual, "tipo_alta", ""))

        if data_alta is not None and not tipo_alta:
            raise serializers.ValidationError(
                {"tipo_alta": ["Informe o tipo de alta ao encerrar o tratamento."]}
            )
        if data_alta is None and tipo_alta:
            raise serializers.ValidationError(
                {"data_alta": ["Informe a data da alta ao registrar o tipo de alta."]}
            )
        if (
            data_alta is None
            and attrs.get("baciloscopia_alta", getattr(atual, "baciloscopia_alta", None))
            is not None
        ):
            raise serializers.ValidationError({"baciloscopia_alta": "Informe a data da alta."})
        return attrs

    class Meta:
        model = ConfirmacaoDiagnostico
        fields = (
            "id_confirmacao",
            "numero_sinan",
            "data_notificacao",
            "forma_clinica",
            "classificacao_operacional",
            "esquema_terapeutico",
            "classificacao_epidemiologica",
            "modo_deteccao",
            "baciloscopia_diagnostico",
            "baciloscopia_alta",
            "proxima_baciloscopia",
            "data_alta",
            "tipo_alta",
            "esta_ativo",
            "pessoa",
            "pessoa_nome",
        )


class RegistroDoseSerializer(SerializerNormalizado[RegistroDose]):
    """Visita mensal da PQT.

    Atenção ao consumir: `peso_atual` chega como **string** ("62.50"), e não number.
    É o comportamento padrão do DRF para DecimalField, mantido de propósito para não
    perder precisão em ponto flutuante.
    """

    paciente_nome = serializers.CharField(source="confirmacao.pessoa.nome_completo", read_only=True)

    class Meta:
        model = RegistroDose
        fields = (
            "id_registro_dose",
            "data_visita",
            "numero_dose",
            "peso_atual",
            "tipo_cartela",
            "dose_supervisionada_tomada",
            "doses_domiciliares_entregues",
            "presenca_reacao_adversa",
            "conduta_medica",
            "confirmacao",
            "paciente_nome",
        )


class MonitoramentoContatoSerializer(SerializerNormalizado[MonitoramentoContato]):
    """Acompanhamento preventivo do contato.

    `apresentou_sintomas` é o único gatilho que converte contato em paciente ativo;
    teste rápido reagente sozinho mantém a pessoa apenas em monitoramento.
    """

    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)

    class Meta:
        model = MonitoramentoContato
        fields = (
            "id_monitoramento",
            "data_avaliacao",
            "mes_acompanhamento",
            "apresentou_sintomas",
            "conduta",
            "pessoa",
            "pessoa_nome",
        )


class PossuiContatoSerializer(SerializerNormalizado[PossuiContato]):
    """Vínculo da árvore de contatos. As duas pontas são `Pessoa`."""

    paciente_indice_nome = serializers.CharField(
        source="paciente_indice.nome_completo", read_only=True
    )
    contato_nome = serializers.CharField(source="contato.nome_completo", read_only=True)
    contato_status = serializers.CharField(source="contato.status_geral", read_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        conduta = attrs.get("desfecho_conduta", getattr(self.instance, "desfecho_conduta", ""))
        outra = attrs.get("conduta_outra", getattr(self.instance, "conduta_outra", "")).strip()
        if conduta == PossuiContato.DesfechoConduta.OUTROS and not outra:
            raise serializers.ValidationError({"conduta_outra": "Informe a conduta."})
        if "desfecho_conduta" in attrs or "conduta_outra" in attrs:
            attrs["conduta_outra"] = (
                outra if conduta == PossuiContato.DesfechoConduta.OUTROS else ""
            )
        return attrs

    class Meta:
        model = PossuiContato
        fields = (
            "id_possui_contato",
            "paciente_indice",
            "paciente_indice_nome",
            "contato",
            "contato_nome",
            "contato_status",
            "grau_parentesco",
            "tipo_contato",
            "data_teste_rapido",
            "resultado_teste_rapido",
            "desfecho_conduta",
            "conduta_outra",
        )


class CadastroContatoSerializer(PessoaSerializer):
    """Entrada do cadastro de contato novo pela árvore do paciente índice.

    Corpo plano: os campos da pessoa mais os três do vínculo. Os erros de validação
    saem no mesmo formato do cadastro de pessoa, para a tela os mostrar sob cada campo.

    `status_geral` é somente leitura: quem entra por aqui é sempre `CONTATO`, e a
    situação nunca é digitada pelo cliente.
    """

    paciente_indice = serializers.PrimaryKeyRelatedField(queryset=Pessoa.objects.all())
    grau_parentesco = serializers.ChoiceField(choices=PossuiContato.GrauParentesco.choices)
    tipo_contato = serializers.ChoiceField(
        choices=PossuiContato.TipoContato.choices,
        default=PossuiContato.TipoContato.DOMICILIAR,
    )

    class Meta(PessoaSerializer.Meta):
        model = Pessoa
        fields = (
            *PessoaSerializer.Meta.fields,
            "paciente_indice",
            "grau_parentesco",
            "tipo_contato",
        )
        read_only_fields = ("status_geral",)


class ValidacaoPlanejamentoFamiliarSerializer(SerializerNormalizado[ValidacaoPlanejamentoFamiliar]):
    """Validação mensal da enfermagem.

    `libera_dispensacao` é a resposta pronta para a tela da farmácia: a decisão de
    travar ou liberar a entrega é calculada aqui, no backend, e nunca reimplementada
    no frontend.
    """

    libera_dispensacao = serializers.ReadOnlyField()
    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)
    profissional_nome = serializers.CharField(
        source="profissional_responsavel.username", read_only=True
    )

    class Meta:
        model = ValidacaoPlanejamentoFamiliar
        fields = (
            "id_validacao",
            "mes_referencia",
            "data_beta_hcg",
            "resultado_beta_hcg",
            "data_anticoncepcional",
            "metodo_anticoncepcional",
            "libera_dispensacao",
            "observacoes",
            "pessoa",
            "pessoa_nome",
            "profissional_responsavel",
            "profissional_nome",
        )


class ReacaoHansenicaSerializer(SerializerNormalizado[ReacaoHansenica]):
    """Reação hansênica tratada em paralelo à PQT.

    `usa_medicamento_teratogenico` é o que aciona o bloqueio da farmácia e vem
    calculado a partir da medicação em uso.
    """

    esta_ativa = serializers.ReadOnlyField()
    usa_medicamento_teratogenico = serializers.ReadOnlyField()
    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        atual = self.instance
        medicacao = attrs.get("medicacao", getattr(atual, "medicacao", ""))
        outra = attrs.get("medicacao_outra", getattr(atual, "medicacao_outra", ""))
        if medicacao == ReacaoHansenica.Medicacao.OUTRA and not outra:
            if atual is None or "medicacao" in attrs or "medicacao_outra" in attrs:
                raise serializers.ValidationError({"medicacao_outra": "Informe a medicação."})
        elif medicacao == ReacaoHansenica.Medicacao.OUTRA and "talidomida" in outra.casefold():
            raise serializers.ValidationError(
                {"medicacao": "Selecione Talidomida para a validação de planejamento familiar."}
            )
        elif medicacao != ReacaoHansenica.Medicacao.OUTRA and (
            "medicacao" in attrs or "medicacao_outra" in attrs
        ):
            attrs["medicacao_outra"] = ""
        inicio = attrs.get("data_inicio", getattr(atual, "data_inicio", None))
        fim = attrs.get("data_fim", getattr(atual, "data_fim", None))
        if inicio is not None and fim is not None and fim < inicio:
            raise serializers.ValidationError(
                {"data_fim": "A data de fim deve ser igual ou posterior ao início."}
            )
        return attrs

    class Meta:
        model = ReacaoHansenica
        fields = (
            "id_reacao",
            "tipo_reacao",
            "classificacao",
            "data_inicio",
            "data_fim",
            "medicacao",
            "medicacao_outra",
            "esta_ativa",
            "usa_medicamento_teratogenico",
            "conduta",
            "pessoa",
            "pessoa_nome",
            "confirmacao",
        )
        # Derivada em ReacaoHansenica.save() pela distancia ate a ultima cura.
        read_only_fields = ("classificacao",)


class DispensacaoReacaoSerializer(SerializerNormalizado[DispensacaoReacao]):
    class Meta:
        model = DispensacaoReacao
        fields = (
            "id_dispensacao",
            "reacao",
            "data_dispensacao",
            "medicacao",
            "medicacao_outra",
            "quantidade",
            "observacoes",
        )
        read_only_fields = ("medicacao", "medicacao_outra")


class AcompanhamentoPosAltaSerializer(SerializerNormalizado[AcompanhamentoPosAlta]):
    """Controle quinquenal pós-cura."""

    paciente_nome = serializers.CharField(source="confirmacao.pessoa.nome_completo", read_only=True)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        indice = attrs.get(
            "indice_baciloscopico", getattr(self.instance, "indice_baciloscopico", None)
        )
        if indice is not None:
            attrs["resultado_baciloscopia"] = (
                AcompanhamentoPosAlta.ResultadoBaciloscopia.POSITIVA
                if indice > 0
                else AcompanhamentoPosAlta.ResultadoBaciloscopia.NEGATIVA
            )
        return attrs

    class Meta:
        model = AcompanhamentoPosAlta
        fields = (
            "id_acompanhamento",
            "ano_acompanhamento",
            "data_avaliacao",
            "resultado_baciloscopia",
            "indice_baciloscopico",
            "suspeita_falencia",
            "conduta",
            "confirmacao",
            "paciente_nome",
        )


class AtendimentoMultidisciplinarSerializer(SerializerNormalizado[AtendimentoMultidisciplinar]):
    """Abas de Serviço Social, Fisioterapia e Psicologia no prontuário unificado."""

    pessoa_nome = serializers.CharField(source="pessoa.nome_completo", read_only=True)
    profissional_nome = serializers.CharField(
        source="profissional_responsavel.username", read_only=True
    )

    class Meta:
        model = AtendimentoMultidisciplinar
        fields = (
            "id_atendimento",
            "especialidade",
            "data_atendimento",
            "dados_atendimento",
            "evolucao",
            "pessoa",
            "pessoa_nome",
            "profissional_responsavel",
            "profissional_nome",
        )


# --- Homologação (ADR 08) ---------------------------------------------------


class FeedbackTesteSerializer(SerializerNormalizado[FeedbackTeste]):
    """Relato enviado pelo botão flutuante.

    O cliente manda só `tipo`, `mensagem` e `rota_atual` (regra 3.2 do `.context/07`).
    Quem é o testador e em que banco ele estava vêm da sessão, no servidor: um campo
    `usuario` ou `banco` no corpo é simplesmente ignorado.
    """

    mensagem = serializers.CharField(max_length=5000)

    class Meta:
        model = FeedbackTeste
        fields = ("id_feedback", "tipo", "mensagem", "rota_atual", "banco", "criado_em")
        read_only_fields = ("id_feedback", "banco", "criado_em")


class LogFrontendSerializer(serializers.Serializer[dict[str, str]]):
    """Exceção capturada pela barreira de erros do React.

    Nenhum campo é recusado por tamanho: um relato de erro recusado seria um erro
    perdido. A view corta o excesso antes de gravar.
    """

    mensagem = serializers.CharField(trim_whitespace=False)
    pilha = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)
    pilha_componentes = serializers.CharField(
        required=False, allow_blank=True, trim_whitespace=False
    )
    rota = serializers.CharField(required=False, allow_blank=True)
