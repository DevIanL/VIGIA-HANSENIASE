"""Views da API do VigiaHanseníase.

Um `ModelViewSet` por entidade, registrados no router em `vigilancia/urls.py`.

Duas preocupações atravessam todas elas:

1. **`select_related` obrigatório.** Os serializers expõem campos de conveniência
   (`pessoa_nome`, `paciente_nome`, `unidade_nome`) que atravessam FK. Sem o join,
   uma listagem de 25 itens dispararia 25 consultas extras.
2. **Filtros declarados.** As telas da Fase 4 quase sempre pedem um recorte — as
   lesões *desta* avaliação, as doses *deste* tratamento, os contatos *deste*
   paciente. Sem filtro no servidor o frontend teria que baixar tudo e peneirar.

O docstring de cada classe aparece como descrição na interface navegável do DRF.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta

from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.db import router, transaction
from django.db.models import OuterRef, QuerySet, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.serializers import BaseSerializer
from rest_framework.views import APIView

from vigilancia.ans import estrutura as estrutura_da_ans
from vigilancia.bancos import banco_atual, banco_do_usuario, bancos_de_teste
from vigilancia.farmacia import avaliar_dispensacao
from vigilancia.filtros import FiltroContato, FiltroPessoa, FiltroTriagem
from vigilancia.indicadores import aniversario, montar_painel
from vigilancia.middleware import CORPO_SEM_BANCO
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
from vigilancia.multidisciplinar import (
    FICHAS,
)
from vigilancia.multidisciplinar import (
    ficha_em_branco as ficha_da_especialidade_em_branco,
)
from vigilancia.regras import (
    aplicar_desfecho_triagem,
    aplicar_resultado_teste_rapido,
    aplicar_situacao_do_tratamento,
    converter_contato_com_sintomas,
)
from vigilancia.serializers import (
    AcompanhamentoPosAltaSerializer,
    AtendimentoMultidisciplinarSerializer,
    AtendimentoTriagemSerializer,
    AvaliacaoClinicaSerializer,
    AvaliacaoNeurologicaSerializer,
    CadastroContatoSerializer,
    ConfirmacaoDiagnosticoSerializer,
    DispensacaoReacaoSerializer,
    FeedbackTesteSerializer,
    InvestigacaoLaboratorialSerializer,
    LesaoSerializer,
    LogFrontendSerializer,
    MonitoramentoContatoSerializer,
    PessoaSerializer,
    PossuiContatoSerializer,
    ReacaoHansenicaSerializer,
    RegistroDoseSerializer,
    UnidadeSaudeSerializer,
    ValidacaoPlanejamentoFamiliarSerializer,
)
from vigilancia.tasks import (
    SITUACAO_AMARELO,
    SITUACAO_EM_DIA,
    SITUACAO_VERMELHO,
    levantar_alertas_pqt,
)

# Vai para logs/erros_frontend.log, e não para o console (ver LOGGING em settings).
logger_frontend = logging.getLogger("vigilancia.frontend")


class UnidadeSaudeViewSet(viewsets.ModelViewSet[UnidadeSaude]):
    """Unidades de saúde de referência (ambulatório e UBS) da territorialização."""

    queryset = UnidadeSaude.objects.all()
    serializer_class = UnidadeSaudeSerializer
    filterset_fields = ("bairro",)
    search_fields = ("nome_unidade__unaccent", "bairro__unaccent")
    ordering_fields = ("nome_unidade", "bairro")


class PessoaViewSet(viewsets.ModelViewSet[Pessoa]):
    """Cadastro central de pacientes e contatos (Master Patient Index).

    Casos descartados continuam aqui, com `status_geral=DESCARTADO`: eles alimentam
    a estatística de produtividade do serviço e não devem ser apagados.
    """

    queryset = Pessoa.objects.filter(arquivado_em__isnull=True).select_related("unidade")
    serializer_class = PessoaSerializer
    filterset_class = FiltroPessoa
    search_fields = ("nome_completo__unaccent", "cartao_sus", "cpf", "nome_mae__unaccent")
    ordering_fields = (
        "nome_completo",
        "data_nascimento",
        "status_geral",
        "unidade__nome_unidade",
        "bairro",
    )

    def perform_destroy(self, instance: Pessoa) -> None:
        if not self.request.user.is_superuser:
            raise PermissionDenied("Somente o administrador pode remover pacientes.")
        instance.arquivado_em = timezone.now()
        instance.save(update_fields=("arquivado_em",))

    @action(detail=True, methods=["get"], url_path="prontuario")
    def prontuario(self, request: Request, pk: str | None = None) -> Response:
        pessoa = self.get_object()
        fichas = ConfirmacaoDiagnostico.objects.filter(pessoa=pessoa).prefetch_related(
            "acompanhamentos_pos_alta"
        )
        contatos = PossuiContato.objects.filter(paciente_indice=pessoa).select_related("contato")
        # O relatório inclui o histórico inteiro, independentemente da paginação das telas.
        return Response(
            {
                "pessoa": PessoaSerializer(pessoa).data,
                "triagens": AtendimentoTriagemSerializer(pessoa.triagens.all(), many=True).data,
                "avaliacoes_clinicas": AvaliacaoClinicaSerializer(
                    AvaliacaoClinica.objects.filter(pessoa=pessoa).prefetch_related("lesoes"),
                    many=True,
                ).data,
                "avaliacoes_neurologicas": AvaliacaoNeurologicaSerializer(
                    AvaliacaoNeurologica.objects.filter(pessoa=pessoa).select_related(
                        "profissional_responsavel"
                    ),
                    many=True,
                ).data,
                "exames_laboratoriais": InvestigacaoLaboratorialSerializer(
                    InvestigacaoLaboratorial.objects.filter(pessoa=pessoa), many=True
                ).data,
                "diagnosticos": ConfirmacaoDiagnosticoSerializer(fichas, many=True).data,
                "doses_pqt": RegistroDoseSerializer(
                    RegistroDose.objects.filter(confirmacao__pessoa=pessoa), many=True
                ).data,
                "reacoes": ReacaoHansenicaSerializer(
                    ReacaoHansenica.objects.filter(pessoa=pessoa), many=True
                ).data,
                "dispensacoes_reacoes": DispensacaoReacaoSerializer(
                    DispensacaoReacao.objects.filter(reacao__pessoa=pessoa), many=True
                ).data,
                "validacoes_planejamento": ValidacaoPlanejamentoFamiliarSerializer(
                    ValidacaoPlanejamentoFamiliar.objects.filter(pessoa=pessoa).select_related(
                        "profissional_responsavel"
                    ),
                    many=True,
                ).data,
                "contatos": PossuiContatoSerializer(contatos, many=True).data,
                "monitoramentos": MonitoramentoContatoSerializer(
                    MonitoramentoContato.objects.filter(pessoa=pessoa), many=True
                ).data,
                "acompanhamentos_pos_alta": AcompanhamentoPosAltaSerializer(
                    AcompanhamentoPosAlta.objects.filter(confirmacao__pessoa=pessoa), many=True
                ).data,
                "atendimentos_multidisciplinares": AtendimentoMultidisciplinarSerializer(
                    AtendimentoMultidisciplinar.objects.filter(pessoa=pessoa).select_related(
                        "profissional_responsavel"
                    ),
                    many=True,
                ).data,
            }
        )


class AtendimentoTriagemViewSet(viewsets.ModelViewSet[AtendimentoTriagem]):
    """Triagem da recepção — a fila do turno da manhã."""

    queryset = AtendimentoTriagem.objects.filter(pessoa__arquivado_em__isnull=True).select_related(
        "pessoa"
    )
    serializer_class = AtendimentoTriagemSerializer
    filterset_class = FiltroTriagem
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_hora_atendimento", "pessoa__nome_completo")

    def perform_create(self, serializer: BaseSerializer[AtendimentoTriagem]) -> None:
        aplicar_desfecho_triagem(serializer.save())

    def perform_update(self, serializer: BaseSerializer[AtendimentoTriagem]) -> None:
        aplicar_desfecho_triagem(serializer.save())


class AvaliacaoClinicaViewSet(viewsets.ModelViewSet[AvaliacaoClinica]):
    """Consultas médicas, com as lesões do body map aninhadas para leitura."""

    queryset = (
        AvaliacaoClinica.objects.filter(pessoa__arquivado_em__isnull=True)
        .select_related("pessoa")
        .prefetch_related("lesoes")
    )
    serializer_class = AvaliacaoClinicaSerializer
    filterset_fields = ("pessoa",)
    search_fields = ("pessoa__nome_completo__unaccent", "motivo_investigacao_clinica__unaccent")
    ordering_fields = ("data_hora_avaliacao_clinica",)


class LesaoViewSet(viewsets.ModelViewSet[Lesao]):
    """Marcações do body map. Filtre por `avaliacao_clinica` para carregar um mapa."""

    queryset = Lesao.objects.filter(
        avaliacao_clinica__pessoa__arquivado_em__isnull=True
    ).select_related("avaliacao_clinica")
    serializer_class = LesaoSerializer
    filterset_fields = (
        "avaliacao_clinica",
        "tipo_lesao",
        "cor_lesao",
        "prurido",
        "perda_pelos",
        "sensibilidade_termica",
        "sensibilidade_dolorosa",
        "sensibilidade_tatil",
    )
    ordering_fields = ("regiao_anatomica",)


class AvaliacaoNeurologicaViewSet(viewsets.ModelViewSet[AvaliacaoNeurologica]):
    """Avaliação Neurológica Simplificada (ANS) e os graus de incapacidade."""

    # O router deriva o basename daqui; a consulta de verdade está em get_queryset.
    queryset = AvaliacaoNeurologica.objects.all()
    serializer_class = AvaliacaoNeurologicaSerializer
    filterset_fields = ("pessoa", "momento_avaliacao", "grau_incapacidade_maior")
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_hora_avaliacao_neurologica", "grau_incapacidade_maior")

    def get_queryset(self) -> QuerySet[AvaliacaoNeurologica]:
        """Traz junto a soma da ANS anterior do mesmo paciente, para a evolução.

        Um subquery por linha no próprio SELECT: a listagem continua sendo uma
        consulta só, em vez de uma a mais para cada avaliação.
        """
        anterior = AvaliacaoNeurologica.objects.filter(
            pessoa=OuterRef("pessoa"),
            data_hora_avaliacao_neurologica__lt=OuterRef("data_hora_avaliacao_neurologica"),
        ).order_by("-data_hora_avaliacao_neurologica")
        return (
            AvaliacaoNeurologica.objects.filter(pessoa__arquivado_em__isnull=True)
            .select_related("pessoa", "profissional_responsavel")
            .annotate(soma_anterior=Subquery(anterior.values("soma_graus_incapacidade")[:1]))
        )

    def perform_create(self, serializer: BaseSerializer[AvaliacaoNeurologica]) -> None:
        """Carimba quem examinou, quando o cliente não informa — é a assinatura da ANS."""
        if not serializer.validated_data.get("profissional_responsavel"):
            serializer.save(profissional_responsavel=self.request.user)
        else:
            serializer.save()


class InvestigacaoLaboratorialViewSet(viewsets.ModelViewSet[InvestigacaoLaboratorial]):
    """Exames solicitados e laudos. Filtre por `status=SOLICITADO` para os pendentes."""

    queryset = InvestigacaoLaboratorial.objects.filter(
        pessoa__arquivado_em__isnull=True
    ).select_related("pessoa")
    serializer_class = InvestigacaoLaboratorialSerializer
    filterset_fields = ("pessoa", "tipo_exame", "status", "resultado_conclusao")
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_solicitacao", "data_resultado")


class ConfirmacaoDiagnosticoViewSet(viewsets.ModelViewSet[ConfirmacaoDiagnostico]):
    """Fichas SINAN.

    Para listar apenas tratamentos em curso use `?data_alta__isnull=true`: é o mesmo
    recorte que o motor de alertas da Fase 3 aplica.
    """

    queryset = (
        ConfirmacaoDiagnostico.objects.filter(pessoa__arquivado_em__isnull=True)
        .select_related("pessoa")
        .prefetch_related("acompanhamentos_pos_alta")
    )
    serializer_class = ConfirmacaoDiagnosticoSerializer
    filterset_fields = {
        "pessoa": ["exact"],
        "classificacao_operacional": ["exact"],
        "forma_clinica": ["exact"],
        "classificacao_epidemiologica": ["exact"],
        "tipo_alta": ["exact"],
        "data_alta": ["exact", "isnull"],
    }
    search_fields = ("pessoa__nome_completo__unaccent", "numero_sinan")
    ordering_fields = ("data_notificacao", "data_alta")

    def perform_create(self, serializer: BaseSerializer[ConfirmacaoDiagnostico]) -> None:
        aplicar_situacao_do_tratamento(serializer.save().pessoa)

    def perform_update(self, serializer: BaseSerializer[ConfirmacaoDiagnostico]) -> None:
        aplicar_situacao_do_tratamento(serializer.save().pessoa)


class RegistroDoseViewSet(viewsets.ModelViewSet[RegistroDose]):
    """Visitas mensais da PQT — o relógio de 28 dias."""

    queryset = RegistroDose.objects.filter(
        confirmacao__pessoa__arquivado_em__isnull=True
    ).select_related("confirmacao__pessoa")
    serializer_class = RegistroDoseSerializer
    filterset_fields = (
        "confirmacao",
        "numero_dose",
        "presenca_reacao_adversa",
        "dose_supervisionada_tomada",
    )
    search_fields = ("confirmacao__pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_visita", "numero_dose")

    def perform_create(self, serializer: BaseSerializer[RegistroDose]) -> None:
        """Recusa a entrega quando o planejamento familiar nao esta validado.

        Bloquear apenas na tela seria encenacao: uma requisicao direta a API entregaria
        a cartela do mesmo jeito, e o desvio fisico que o sistema existe para conter
        teria so mudado de lugar. Ver vigilancia/farmacia.py.
        """
        dados = serializer.validated_data
        confirmacao = dados["confirmacao"]
        decisao = avaliar_dispensacao(
            confirmacao.pessoa, dados.get("data_visita") or timezone.localdate()
        )
        if not decisao.liberado:
            raise ValidationError(
                {
                    "bloqueio_planejamento_familiar": decisao.motivo,
                    "pendencias": decisao.pendencias,
                    "medicacoes_teratogenicas": decisao.medicacoes_teratogenicas,
                    "mes_referencia": decisao.mes_referencia,
                }
            )
        serializer.save()


class MonitoramentoContatoViewSet(viewsets.ModelViewSet[MonitoramentoContato]):
    """Acompanhamento preventivo dos contatos.

    `?apresentou_sintomas=true` lista quem precisa voltar para a triagem.
    """

    queryset = MonitoramentoContato.objects.filter(
        pessoa__arquivado_em__isnull=True
    ).select_related("pessoa")
    serializer_class = MonitoramentoContatoSerializer
    filterset_fields = ("pessoa", "mes_acompanhamento", "apresentou_sintomas")
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_avaliacao", "mes_acompanhamento")

    def perform_create(self, serializer: BaseSerializer[MonitoramentoContato]) -> None:
        converter_contato_com_sintomas(serializer.save())

    def perform_update(self, serializer: BaseSerializer[MonitoramentoContato]) -> None:
        converter_contato_com_sintomas(serializer.save())


class PossuiContatoViewSet(viewsets.ModelViewSet[PossuiContato]):
    """Árvore de contatos. `?paciente_indice=<uuid>` devolve a casa de um paciente."""

    queryset = PossuiContato.objects.filter(
        paciente_indice__arquivado_em__isnull=True, contato__arquivado_em__isnull=True
    ).select_related("paciente_indice", "contato")
    serializer_class = PossuiContatoSerializer
    filterset_class = FiltroContato
    search_fields = ("contato__nome_completo__unaccent", "paciente_indice__nome_completo__unaccent")
    ordering_fields = (
        "contato__nome_completo",
        "contato__status_geral",
        "paciente_indice__nome_completo",
        "data_teste_rapido",
        "desfecho_conduta",
    )

    def perform_create(self, serializer: BaseSerializer[PossuiContato]) -> None:
        aplicar_resultado_teste_rapido(serializer.save())

    def perform_update(self, serializer: BaseSerializer[PossuiContato]) -> None:
        aplicar_resultado_teste_rapido(serializer.save())

    @action(detail=False, methods=["post"], url_path="cadastrar")
    def cadastrar(self, request: Request) -> Response:
        """Cadastra uma pessoa nova já como contato do paciente índice.

        Contato não passa pela recepção: lá ele entraria como `SUSPEITO`, e quem
        está na árvore de um paciente está em vigilância, não sob suspeita. A pessoa
        nasce `CONTATO` e o vínculo é criado na mesma transação — se um dos dois
        falhar, nada é gravado e não sobra cadastro solto fora da árvore.
        """
        entrada = CadastroContatoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = dict(entrada.validated_data)
        paciente_indice = dados.pop("paciente_indice")
        grau_parentesco = dados.pop("grau_parentesco")
        tipo_contato = dados.pop("tipo_contato")

        # A transação abre no banco onde as gravações vão cair. Sem o `using`, ela
        # abriria no `default` enquanto a pessoa e o vínculo iriam para o banco do
        # testador (ADR 08), e a promessa de "nada é gravado" deixaria de valer.
        with transaction.atomic(using=router.db_for_write(Pessoa)):
            contato = Pessoa.objects.create(**dados, status_geral=Pessoa.StatusGeral.CONTATO)
            vinculo = PossuiContato.objects.create(
                paciente_indice=paciente_indice,
                contato=contato,
                grau_parentesco=grau_parentesco,
                tipo_contato=tipo_contato,
            )

        return Response(PossuiContatoSerializer(vinculo).data, status=status.HTTP_201_CREATED)


class ValidacaoPlanejamentoFamiliarViewSet(viewsets.ModelViewSet[ValidacaoPlanejamentoFamiliar]):
    """Validação mensal da enfermagem que libera a farmácia.

    A tela da farmácia consulta por `?pessoa=<uuid>&mes_referencia=<AAAA-MM-01>` e lê
    `libera_dispensacao` na resposta. A decisão de travar ou liberar é do backend.
    """

    queryset = ValidacaoPlanejamentoFamiliar.objects.filter(
        pessoa__arquivado_em__isnull=True
    ).select_related("pessoa", "profissional_responsavel")
    serializer_class = ValidacaoPlanejamentoFamiliarSerializer
    filterset_fields = ("pessoa", "mes_referencia", "resultado_beta_hcg")
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("mes_referencia",)


class ReacaoHansenicaViewSet(viewsets.ModelViewSet[ReacaoHansenica]):
    """Reações Tipo 1 e 2 tratadas em paralelo à PQT.

    `?medicacao=TALIDOMIDA&data_fim__isnull=true` identifica quem está em uso de
    teratogênico — a condição que aciona o bloqueio da farmácia.
    """

    queryset = ReacaoHansenica.objects.filter(pessoa__arquivado_em__isnull=True).select_related(
        "pessoa", "confirmacao"
    )
    serializer_class = ReacaoHansenicaSerializer
    filterset_fields = {
        "pessoa": ["exact"],
        "confirmacao": ["exact"],
        "tipo_reacao": ["exact"],
        "classificacao": ["exact"],
        "medicacao": ["exact"],
        "data_fim": ["exact", "isnull"],
    }
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_inicio", "data_fim")


class DispensacaoReacaoViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet[DispensacaoReacao],
):
    queryset = DispensacaoReacao.objects.filter(
        reacao__pessoa__arquivado_em__isnull=True
    ).select_related("reacao__pessoa")
    serializer_class = DispensacaoReacaoSerializer
    filterset_fields = ("reacao", "reacao__pessoa")
    ordering_fields = ("data_dispensacao",)

    def perform_create(self, serializer: BaseSerializer[DispensacaoReacao]) -> None:
        dados = serializer.validated_data
        with transaction.atomic(using=router.db_for_write(ReacaoHansenica)):
            reacao = ReacaoHansenica.objects.select_for_update().get(pk=dados["reacao"].pk)
            quando = dados.get("data_dispensacao", timezone.localdate())
            if not reacao.esta_ativa or quando < reacao.data_inicio:
                raise ValidationError({"reacao": "A reação precisa estar em tratamento."})
            if not reacao.medicacao or (
                reacao.medicacao == ReacaoHansenica.Medicacao.OUTRA and not reacao.medicacao_outra
            ):
                raise ValidationError({"reacao": "Informe a medicação da reação na Vigilância."})
            decisao = avaliar_dispensacao(reacao.pessoa, quando)
            if not decisao.liberado:
                raise ValidationError({"bloqueio_planejamento_familiar": decisao.motivo})
            serializer.save(
                reacao=reacao, medicacao=reacao.medicacao, medicacao_outra=reacao.medicacao_outra
            )


class AcompanhamentoPosAltaViewSet(viewsets.ModelViewSet[AcompanhamentoPosAlta]):
    """Controle quinquenal pós-cura. `?suspeita_falencia=true` lista os casos de risco."""

    queryset = AcompanhamentoPosAlta.objects.filter(
        confirmacao__pessoa__arquivado_em__isnull=True
    ).select_related("confirmacao__pessoa")
    serializer_class = AcompanhamentoPosAltaSerializer
    filterset_fields = (
        "confirmacao",
        "ano_acompanhamento",
        "resultado_baciloscopia",
        "suspeita_falencia",
    )
    search_fields = ("confirmacao__pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_avaliacao", "ano_acompanhamento")


class AtendimentoMultidisciplinarViewSet(viewsets.ModelViewSet[AtendimentoMultidisciplinar]):
    """Abas de Serviço Social, Fisioterapia e Psicologia no prontuário unificado."""

    queryset = AtendimentoMultidisciplinar.objects.filter(
        pessoa__arquivado_em__isnull=True
    ).select_related("pessoa", "profissional_responsavel")
    serializer_class = AtendimentoMultidisciplinarSerializer
    filterset_fields = ("pessoa", "especialidade")
    search_fields = ("pessoa__nome_completo__unaccent",)
    ordering_fields = ("data_atendimento",)

    def perform_create(self, serializer: BaseSerializer[AtendimentoMultidisciplinar]) -> None:
        """Carimba quem preencheu, quando o cliente nao informa.

        A ficha e de uma especialidade e precisa dizer de quem e a assinatura: numa
        equipe multidisciplinar, "quem escreveu isto" e parte do registro clinico.
        """
        dados = serializer.validated_data
        if not dados.get("profissional_responsavel"):
            serializer.save(profissional_responsavel=self.request.user)
        else:
            serializer.save()


class SessaoView(APIView):
    """Sessão do profissional — quem está logado, entrar e sair.

    Existe porque a API roda sob `IsAuthenticated` (decisão D4) e o frontend precisa
    de um caminho em JSON para autenticar. A alternativa seria mandar a equipe usar
    o formulário HTML do DRF, que não cabe numa SPA.

    O `GET` vem decorado com `ensure_csrf_cookie`: é ele que entrega o cookie
    `csrftoken` que o cliente devolve no cabeçalho `X-CSRFToken` a cada escrita.
    """

    permission_classes = (permissions.AllowAny,)

    @method_decorator(ensure_csrf_cookie)
    def get(self, request: Request) -> Response:
        """Descreve a sessão atual. Responde 200 mesmo deslogado, para o frontend
        conseguir decidir entre mostrar o login ou o sistema.

        `banco` é o banco de testes da conta na homologação (ADR 08) e `None` fora
        dela. O frontend só o exibe; quem roteia é o `TenantMiddleware`.
        """
        usuario = request.user
        deslogado: dict[str, object] = {"autenticado": False, "usuario": None, "perfis": []}
        if not isinstance(usuario, User):
            return Response(deslogado)
        banco = banco_do_usuario(usuario)
        if banco is None:
            # Sessão aberta antes de a conta perder o banco: vale como deslogada,
            # senão a tela abriria o sistema e cada consulta voltaria 403.
            logout(request)
            return Response(deslogado)
        return Response(
            {
                "autenticado": True,
                "usuario": usuario.get_username(),
                "nome": usuario.get_full_name() or usuario.get_username(),
                "perfis": sorted(usuario.groups.values_list("name", flat=True)),
                "e_administrador": usuario.is_superuser,
                "banco": banco if bancos_de_teste() else None,
            }
        )

    def post(self, request: Request) -> Response:
        """Autentica e abre a sessão."""
        # request.data pode ser lista quando o corpo e um array JSON; um corpo
        # fora do formato esperado vira credencial vazia, e nao erro 500.
        corpo = request.data if isinstance(request.data, dict) else {}
        usuario = authenticate(
            request,
            username=corpo.get("usuario", ""),
            password=corpo.get("senha", ""),
        )
        if usuario is None:
            return Response(
                {"detail": "Usuário ou senha inválidos."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        # A senha confere, mas a conta não tem banco de testes: recusar aqui, e não
        # abrir uma sessão em que toda consulta voltaria 403.
        if isinstance(usuario, User) and banco_do_usuario(usuario) is None:
            return Response(CORPO_SEM_BANCO, status=status.HTTP_403_FORBIDDEN)
        login(request, usuario)
        return self.get(request)

    def delete(self, request: Request) -> Response:
        """Encerra a sessão."""
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AlertasPQTView(APIView):
    """Painel de alertas de atraso da PQT, já ordenado por criticidade.

    Publica por HTTP o mesmo `levantar_alertas_pqt` que a task do Celery executa —
    a classificação de cor tem uma fonte só. O resumo vem calculado junto para o
    dashboard exibir os contadores sem refazer a conta.
    """

    def get(self, request: Request) -> Response:
        alertas = levantar_alertas_pqt()
        resumo = {
            "total": len(alertas),
            SITUACAO_EM_DIA.lower(): 0,
            SITUACAO_AMARELO.lower(): 0,
            SITUACAO_VERMELHO.lower(): 0,
        }
        for alerta in alertas:
            resumo[str(alerta["situacao"]).lower()] += 1
        return Response(
            {
                "gerado_em": timezone.localdate().isoformat(),
                "resumo": resumo,
                "alertas": alertas,
            }
        )


class IndicadoresView(APIView):
    """Painel completo do Dashboard: indicadores MS, perfil, desfechos, produção e pendências.

    `?inicio=YYYY-MM-DD&fim=YYYY-MM-DD` delimita o período (padrão: os últimos 12
    meses). As pendências ignoram o período — são sempre as de hoje.

    Parâmetro desconhecido ou data inválida vira 400, pelo mesmo motivo do
    `FiltrosEstritos`: um período ignorado em silêncio devolveria outro recorte com
    cara de ser o pedido.
    """

    PARAMETROS = frozenset({"inicio", "fim", "format"})

    def get(self, request: Request) -> Response:
        desconhecidos = sorted(set(request.query_params) - self.PARAMETROS)
        if desconhecidos:
            raise ValidationError(
                {
                    "detail": "Parâmetro desconhecido.",
                    "parametros_desconhecidos": desconhecidos,
                    "parametros_aceitos": ["fim", "inicio"],
                }
            )

        hoje = timezone.localdate()
        fim = self._data(request, "fim") or hoje
        inicio = self._data(request, "inicio") or aniversario(fim, -1) + timedelta(days=1)
        if inicio > fim:
            raise ValidationError({"detail": "`inicio` não pode ser depois de `fim`."})
        return Response(montar_painel(inicio, fim))

    @staticmethod
    def _data(request: Request, nome: str) -> date | None:
        bruto = request.query_params.get(nome)
        if not bruto:
            return None
        try:
            return date.fromisoformat(bruto)
        except ValueError:
            raise ValidationError({nome: "Data inválida; use YYYY-MM-DD."}) from None


class EstruturaANSView(APIView):
    """Desenho da Avaliação Neurológica Simplificada, servido pelo backend.

    O formulário do frontend é montado a partir daqui — itens da face, nervos, ações
    de força, pontos de monofilamento, anotações, rótulos e a ficha em branco vêm
    todos de `vigilancia/ans.py`, que é o mesmo módulo que calcula o GIF.

    Sem isso, a tela e o cálculo seriam duas listas mantidas à mão em linguagens
    diferentes: bastaria alguém acrescentar um achado num lado para o outro passar a
    ignorá-lo em silêncio.
    """

    def get(self, request: Request) -> Response:
        return Response(estrutura_da_ans())


class EstruturaMultidisciplinarView(APIView):
    """Desenho das fichas de Serviço Social, Fisioterapia e Psicologia.

    Cada campo se descreve por um `tipo`, e o frontend desenha o controle
    correspondente. Acrescentar um campo em `vigilancia/multidisciplinar.py` o faz
    aparecer na tela sem tocar em TypeScript.
    """

    def get(self, request: Request) -> Response:
        return Response(
            {
                "fichas": FICHAS,
                "em_branco": {
                    especialidade: ficha_da_especialidade_em_branco(especialidade)
                    for especialidade in FICHAS
                },
            }
        )


class DispensacaoView(APIView):
    """Decisao da farmacia sobre entregar a PQT a uma paciente neste mes.

    A tela consulta antes de mostrar o formulario, mas nao depende disso para a
    seguranca: a recusa de verdade acontece no POST de RegistroDose.
    """

    def get(self, request: Request) -> Response:
        identificador = request.query_params.get("pessoa")
        if not identificador:
            raise ValidationError({"pessoa": ["Informe o identificador da paciente."]})
        pessoa = get_object_or_404(Pessoa, pk=identificador, arquivado_em__isnull=True)

        mes = request.query_params.get("mes")
        try:
            competencia = date.fromisoformat(f"{mes}-01") if mes else timezone.localdate()
        except ValueError:
            raise ValidationError({"mes": ["Use o formato AAAA-MM."]}) from None

        decisao = avaliar_dispensacao(pessoa, competencia)
        return Response(
            {
                "paciente": pessoa.nome_completo,
                "idade": pessoa.idade,
                "sexo": pessoa.sexo,
                "liberado": decisao.liberado,
                "aplica_regra": decisao.aplica_regra,
                "motivo": decisao.motivo,
                "pendencias": decisao.pendencias,
                "medicacoes_teratogenicas": decisao.medicacoes_teratogenicas,
                "mes_referencia": decisao.mes_referencia,
                "validacao_id": decisao.validacao_id,
            }
        )


# --- Homologação (ADR 08) ---------------------------------------------------


class FeedbackTesteViewSet(mixins.CreateModelMixin, viewsets.GenericViewSet[FeedbackTeste]):
    """Recebe o feedback do botão flutuante da versão de testes.

    Só criação: um testador não lê o relato dos outros, e o desenvolvedor lê todos
    no admin. O registro vai para o banco `default` pelo router, seja qual for o
    banco do testador; o banco e a conta vêm da sessão.
    """

    queryset = FeedbackTeste.objects.all()
    serializer_class = FeedbackTesteSerializer

    def perform_create(self, serializer: BaseSerializer[FeedbackTeste]) -> None:
        serializer.save(usuario=self.request.user, banco=banco_atual())


# Tetos do relato de erro do frontend: uma pilha enorme (ou um cliente com defeito
# em laço) não pode encher o disco do servidor.
LIMITES_LOG_FRONTEND = {"mensagem": 2000, "pilha": 10_000, "pilha_componentes": 10_000, "rota": 300}


def _cortar(texto: str, limite: int) -> str:
    return texto if len(texto) <= limite else f"{texto[:limite]}... [cortado]"


class LogFrontendView(APIView):
    """Recebe a exceção que a barreira de erros do React capturou.

    Grava em `logs/erros_frontend.log` (logger `vigilancia.frontend`), com a rota, a
    conta e o banco, para o erro de renderização que o testador viu na tela chegar
    ao desenvolvedor mesmo sem ninguém relatar.
    """

    def post(self, request: Request) -> Response:
        entrada = LogFrontendSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)
        dados = {
            campo: _cortar(entrada.validated_data.get(campo, ""), limite)
            for campo, limite in LIMITES_LOG_FRONTEND.items()
        }
        partes = [
            f"Erro no React em {dados['rota'] or '?'} "
            f"(conta {request.user.get_username()}, banco {banco_atual()}): {dados['mensagem']}"
        ]
        if dados["pilha"]:
            partes.append(dados["pilha"])
        if dados["pilha_componentes"]:
            partes.append(f"Componentes:{dados['pilha_componentes']}")
        # Texto já montado, sem argumentos: um `%` vindo do cliente não é formatado.
        logger_frontend.error("\n".join(partes))
        return Response(status=status.HTTP_204_NO_CONTENT)
