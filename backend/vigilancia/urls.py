"""Roteamento da API do VigiaHanseníase.

O `DefaultRouter` gera as rotas de lista e de detalhe de cada ViewSet e ainda publica
um índice navegável na raiz de `/api/`, onde dá para ver a superfície inteira da API
de uma vez só.

Os nomes das rotas seguem o português do domínio, para casar com o vocabulário que a
equipe do ambulatório usa no dia a dia.
"""

from __future__ import annotations

from django.urls import path
from rest_framework.routers import DefaultRouter

from vigilancia import views

router = DefaultRouter()

# Cadastro e territorialização
router.register("unidades-saude", views.UnidadeSaudeViewSet, basename="unidade-saude")
router.register("pessoas", views.PessoaViewSet, basename="pessoa")

# Fase 1 do fluxo: acolhimento e triagem
router.register("triagens", views.AtendimentoTriagemViewSet, basename="triagem")

# Fase 2: avaliação clínica e diagnóstico
router.register("avaliacoes-clinicas", views.AvaliacaoClinicaViewSet, basename="avaliacao-clinica")
router.register("lesoes", views.LesaoViewSet, basename="lesao")
router.register(
    "avaliacoes-neurologicas",
    views.AvaliacaoNeurologicaViewSet,
    basename="avaliacao-neurologica",
)
router.register(
    "investigacoes-laboratoriais",
    views.InvestigacaoLaboratorialViewSet,
    basename="investigacao-laboratorial",
)
router.register(
    "confirmacoes-diagnostico",
    views.ConfirmacaoDiagnosticoViewSet,
    basename="confirmacao-diagnostico",
)

# Fase 3: tratamento mensal
router.register("registros-doses", views.RegistroDoseViewSet, basename="registro-dose")

# Fase 4: rede de apoio e equipe multidisciplinar
router.register("contatos", views.PossuiContatoViewSet, basename="contato")
router.register(
    "monitoramentos-contato",
    views.MonitoramentoContatoViewSet,
    basename="monitoramento-contato",
)
router.register(
    "atendimentos-multidisciplinares",
    views.AtendimentoMultidisciplinarViewSet,
    basename="atendimento-multidisciplinar",
)

# Fase 5: reações, farmácia protegida e controle quinquenal
router.register(
    "validacoes-planejamento-familiar",
    views.ValidacaoPlanejamentoFamiliarViewSet,
    basename="validacao-planejamento-familiar",
)
router.register("reacoes-hansenicas", views.ReacaoHansenicaViewSet, basename="reacao-hansenica")
router.register(
    "dispensacoes-reacao", views.DispensacaoReacaoViewSet, basename="dispensacao-reacao"
)
router.register(
    "acompanhamentos-pos-alta",
    views.AcompanhamentoPosAltaViewSet,
    basename="acompanhamento-pos-alta",
)

# Versao de testes (ADR 08): so criacao; o desenvolvedor le no admin
router.register("feedbacks", views.FeedbackTesteViewSet, basename="feedback")

# Rotas que nao sao CRUD de entidade: a sessao do profissional e o painel de
# alertas, que e calculo e nao tabela.
urlpatterns = [
    path("sessao/", views.SessaoView.as_view(), name="sessao"),
    path("logs/frontend/", views.LogFrontendView.as_view(), name="logs-frontend"),
    path("alertas/pqt/", views.AlertasPQTView.as_view(), name="alertas-pqt"),
    path("indicadores/", views.IndicadoresView.as_view(), name="indicadores"),
    path(
        "farmacia/dispensacao/",
        views.DispensacaoView.as_view(),
        name="farmacia-dispensacao",
    ),
    path("ans/estrutura/", views.EstruturaANSView.as_view(), name="ans-estrutura"),
    path(
        "multidisciplinar/estrutura/",
        views.EstruturaMultidisciplinarView.as_view(),
        name="multidisciplinar-estrutura",
    ),
    *router.urls,
]
