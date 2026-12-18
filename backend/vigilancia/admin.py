"""Registro das entidades no Django Admin.

Serve como ferramenta interna da equipe e como painel de inspeção durante o
desenvolvimento. A porta de entrada dos profissionais continua sendo o frontend
da Fase 4 — o admin não substitui as telas, que é onde moram as regras clínicas.
"""

from __future__ import annotations

from django.contrib import admin
from django.http import HttpRequest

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
    RegistroAuditoria,
    RegistroDose,
    UnidadeSaude,
    ValidacaoPlanejamentoFamiliar,
)


@admin.register(UnidadeSaude)
class UnidadeSaudeAdmin(admin.ModelAdmin[UnidadeSaude]):
    list_display = ("nome_unidade", "bairro")
    search_fields = ("nome_unidade", "bairro")


@admin.register(Pessoa)
class PessoaAdmin(admin.ModelAdmin[Pessoa]):
    list_display = ("nome_completo", "data_nascimento", "sexo", "status_geral", "unidade")
    list_filter = ("status_geral", "sexo", "gestante", "unidade", "arquivado_em")
    search_fields = ("nome_completo", "cartao_sus", "cpf", "nome_mae")

    def has_delete_permission(self, request: HttpRequest, obj: Pessoa | None = None) -> bool:
        return request.user.is_superuser

    def get_readonly_fields(
        self, request: HttpRequest, obj: Pessoa | None = None
    ) -> tuple[str, ...]:
        return () if request.user.is_superuser else ("arquivado_em",)


@admin.register(AtendimentoTriagem)
class AtendimentoTriagemAdmin(admin.ModelAdmin[AtendimentoTriagem]):
    list_display = ("pessoa", "data_hora_atendimento", "origem_encaminhamento", "desfecho")
    list_filter = ("desfecho", "origem_encaminhamento")
    search_fields = ("pessoa__nome_completo",)


class LesaoInline(admin.TabularInline[Lesao, AvaliacaoClinica]):
    """As lesões vivem dentro da consulta que as registrou."""

    model = Lesao
    extra = 0


@admin.register(AvaliacaoClinica)
class AvaliacaoClinicaAdmin(admin.ModelAdmin[AvaliacaoClinica]):
    list_display = ("pessoa", "data_hora_avaliacao_clinica", "motivo_investigacao_clinica")
    search_fields = ("pessoa__nome_completo",)
    inlines = (LesaoInline,)


@admin.register(Lesao)
class LesaoAdmin(admin.ModelAdmin[Lesao]):
    list_display = ("regiao_anatomica", "tipo_lesao", "cor_lesao", "sensibilidade_termica")
    list_filter = ("tipo_lesao", "cor_lesao", "sensibilidade_termica")


@admin.register(AvaliacaoNeurologica)
class AvaliacaoNeurologicaAdmin(admin.ModelAdmin[AvaliacaoNeurologica]):
    list_display = (
        "pessoa",
        "momento_avaliacao",
        "grau_incapacidade_maior",
        "soma_graus_incapacidade",
        "profissional_responsavel",
    )
    list_filter = ("momento_avaliacao", "grau_incapacidade_maior")
    search_fields = ("pessoa__nome_completo",)


@admin.register(InvestigacaoLaboratorial)
class InvestigacaoLaboratorialAdmin(admin.ModelAdmin[InvestigacaoLaboratorial]):
    list_display = ("pessoa", "tipo_exame", "status", "data_solicitacao", "resultado_conclusao")
    list_filter = ("tipo_exame", "status", "resultado_conclusao")
    search_fields = ("pessoa__nome_completo",)


@admin.register(ConfirmacaoDiagnostico)
class ConfirmacaoDiagnosticoAdmin(admin.ModelAdmin[ConfirmacaoDiagnostico]):
    list_display = (
        "pessoa",
        "numero_sinan",
        "classificacao_operacional",
        "data_notificacao",
        "data_alta",
        "tipo_alta",
    )
    list_filter = ("classificacao_operacional", "forma_clinica", "tipo_alta")
    search_fields = ("pessoa__nome_completo", "numero_sinan")


@admin.register(RegistroDose)
class RegistroDoseAdmin(admin.ModelAdmin[RegistroDose]):
    list_display = (
        "confirmacao",
        "numero_dose",
        "data_visita",
        "dose_supervisionada_tomada",
        "presenca_reacao_adversa",
    )
    list_filter = ("presenca_reacao_adversa", "dose_supervisionada_tomada")
    search_fields = ("confirmacao__pessoa__nome_completo",)


@admin.register(MonitoramentoContato)
class MonitoramentoContatoAdmin(admin.ModelAdmin[MonitoramentoContato]):
    list_display = ("pessoa", "mes_acompanhamento", "data_avaliacao", "apresentou_sintomas")
    list_filter = ("mes_acompanhamento", "apresentou_sintomas")
    search_fields = ("pessoa__nome_completo",)


@admin.register(PossuiContato)
class PossuiContatoAdmin(admin.ModelAdmin[PossuiContato]):
    list_display = (
        "paciente_indice",
        "contato",
        "grau_parentesco",
        "tipo_contato",
        "resultado_teste_rapido",
    )
    list_filter = ("tipo_contato", "resultado_teste_rapido", "desfecho_conduta")
    search_fields = ("paciente_indice__nome_completo", "contato__nome_completo")


@admin.register(ValidacaoPlanejamentoFamiliar)
class ValidacaoPlanejamentoFamiliarAdmin(admin.ModelAdmin[ValidacaoPlanejamentoFamiliar]):
    list_display = (
        "pessoa",
        "mes_referencia",
        "resultado_beta_hcg",
        "data_anticoncepcional",
        "libera_dispensacao",
    )
    list_filter = ("resultado_beta_hcg",)
    search_fields = ("pessoa__nome_completo",)


@admin.register(ReacaoHansenica)
class ReacaoHansenicaAdmin(admin.ModelAdmin[ReacaoHansenica]):
    list_display = ("pessoa", "tipo_reacao", "medicacao", "data_inicio", "data_fim")
    list_filter = ("tipo_reacao", "classificacao", "medicacao")
    search_fields = ("pessoa__nome_completo",)


@admin.register(DispensacaoReacao)
class DispensacaoReacaoAdmin(admin.ModelAdmin[DispensacaoReacao]):
    list_display = ("reacao", "data_dispensacao", "medicacao", "quantidade")
    search_fields = ("reacao__pessoa__nome_completo",)


@admin.register(AcompanhamentoPosAlta)
class AcompanhamentoPosAltaAdmin(admin.ModelAdmin[AcompanhamentoPosAlta]):
    list_display = (
        "confirmacao",
        "ano_acompanhamento",
        "data_avaliacao",
        "resultado_baciloscopia",
        "suspeita_falencia",
    )
    list_filter = ("ano_acompanhamento", "resultado_baciloscopia", "suspeita_falencia")


@admin.register(AtendimentoMultidisciplinar)
class AtendimentoMultidisciplinarAdmin(admin.ModelAdmin[AtendimentoMultidisciplinar]):
    list_display = ("pessoa", "especialidade", "data_atendimento", "profissional_responsavel")
    list_filter = ("especialidade",)
    search_fields = ("pessoa__nome_completo",)


# --- Homologação (ADR 08): o painel do desenvolvedor ------------------------


@admin.register(FeedbackTeste)
class FeedbackTesteAdmin(admin.ModelAdmin[FeedbackTeste]):
    """Os relatos dos testadores, de todos os bancos, num lugar só.

    O relato é do testador: só o `resolvido` é editável, direto na lista.
    """

    list_display = ("criado_em", "tipo", "usuario", "banco", "rota_atual", "resumo", "resolvido")
    list_display_links = ("criado_em",)
    list_editable = ("resolvido",)
    list_filter = ("resolvido", "tipo", "banco", "usuario")
    search_fields = ("mensagem", "rota_atual")
    date_hierarchy = "criado_em"
    readonly_fields = ("tipo", "mensagem", "rota_atual", "banco", "usuario", "criado_em")

    @admin.display(description="mensagem")
    def resumo(self, feedback: FeedbackTeste) -> str:
        texto = feedback.mensagem
        return texto if len(texto) <= 80 else f"{texto[:77]}..."

    def has_add_permission(self, request: HttpRequest) -> bool:
        # Feedback nasce do botão na tela, que anexa a rota e o banco.
        return False


@admin.register(RegistroAuditoria)
class RegistroAuditoriaAdmin(admin.ModelAdmin[RegistroAuditoria]):
    """Trilha de auditoria: só leitura. Uma trilha editável não provaria nada."""

    list_display = ("criado_em", "acao", "modelo", "id_registro", "usuario", "banco")
    list_filter = ("acao", "modelo", "banco", "usuario")
    search_fields = ("id_registro",)
    date_hierarchy = "criado_em"

    def has_add_permission(self, request: HttpRequest) -> bool:
        return False

    def has_change_permission(
        self, request: HttpRequest, obj: RegistroAuditoria | None = None
    ) -> bool:
        return False

    def has_delete_permission(
        self, request: HttpRequest, obj: RegistroAuditoria | None = None
    ) -> bool:
        return False
