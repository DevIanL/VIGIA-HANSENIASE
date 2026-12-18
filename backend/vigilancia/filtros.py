"""Backend de filtros da API.

O `DjangoFilterBackend` padrão **ignora em silêncio** qualquer parâmetro que não
reconheça. `?perda_pelos=true` num endpoint que não declarou esse filtro devolve a
lista inteira, com HTTP 200 e cara de sucesso.

Em sistema clínico isso é perigoso de um jeito específico: a consulta "lesões com
sensibilidade térmica ausente" passaria a devolver *todas* as lesões, e quem lê o
resultado não teria como perceber. O erro se disfarça de resposta certa.

Este backend transforma esse silêncio em 400.
"""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Any

from django.db.models import OuterRef, Q, QuerySet, Subquery
from django.utils import timezone
from django_filters.rest_framework import (
    BaseInFilter,
    BooleanFilter,
    CharFilter,
    ChoiceFilter,
    DateFilter,
    DjangoFilterBackend,
    FilterSet,
    NumberFilter,
    UUIDFilter,
)
from rest_framework.exceptions import ValidationError
from rest_framework.request import Request
from rest_framework.views import APIView

from vigilancia.models import (
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    Pessoa,
    PossuiContato,
)
from vigilancia.regras import ORDEM_FICHA_QUE_DEFINE
from vigilancia.tasks import (
    SITUACAO_AMARELO,
    SITUACAO_EM_DIA,
    SITUACAO_VERMELHO,
    levantar_alertas_pqt,
)

#: Parâmetros que não são filtro de campo e que sempre podem aparecer na URL.
PARAMETROS_LIVRES = frozenset({"search", "ordering", "page", "page_size", "format"})


# django-filter nao publica stubs, entao a classe base chega como Any. O ignore e
# pontual para nao afrouxar disallow_subclassing_any no projeto inteiro.
class FiltrosEstritos(DjangoFilterBackend):  # type: ignore[misc]
    """Recusa parâmetros de filtro desconhecidos em vez de ignorá-los."""

    def filter_queryset(
        self, request: Request, queryset: QuerySet[Any], view: APIView
    ) -> QuerySet[Any]:
        filterset = self.get_filterset(request, queryset, view)
        if filterset is not None:
            desconhecidos = sorted(
                set(request.query_params) - set(filterset.filters) - PARAMETROS_LIVRES
            )
            if desconhecidos:
                raise ValidationError(
                    {
                        "detail": (
                            "Parâmetro de filtro desconhecido. A consulta foi recusada "
                            "para não devolver a lista inteira como se fosse o recorte "
                            "pedido."
                        ),
                        "filtros_desconhecidos": desconhecidos,
                        "filtros_aceitos": sorted(filterset.filters),
                    }
                )
        filtrado: QuerySet[Any] = super().filter_queryset(request, queryset, view)
        return filtrado


class ListaDeEscolhasFilter(BaseInFilter, ChoiceFilter):  # type: ignore[misc]
    """Lista separada por vírgula em que **cada** item precisa ser uma escolha válida.

    O `__in` gerado por `filterset_fields` valida só o formato: `?status_geral__in=XYZ`
    devolveria uma lista vazia com HTTP 200 — o mesmo erro silencioso que o backend
    estrito existe para impedir, só que ao contrário.
    """


class ListaDeUUIDsFilter(BaseInFilter, UUIDFilter):  # type: ignore[misc]
    """Lista de UUIDs separada por vírgula; um item malformado vira 400."""


SITUACOES_ALERTA_PQT = (
    (SITUACAO_EM_DIA, "Em dia"),
    (SITUACAO_AMARELO, "Retorno se aproximando"),
    (SITUACAO_VERMELHO, "Faltou"),
)


def subtrair_anos(dia: date, anos: int) -> date:
    """Mesma data `anos` antes; 29/02 cai em 28/02 se o ano de destino não é bissexto."""
    try:
        return dia.replace(year=dia.year - anos)
    except ValueError:
        return dia.replace(year=dia.year - anos, day=28)


def _da_ficha_que_define(campo: str) -> Subquery:
    """Valor de `campo` na ficha SINAN que define a situação da pessoa.

    Usa a mesma ordem de `regras.confirmacao_que_define_a_situacao`: quem teve
    recidiva é filtrado pela ficha aberta, não pela forma clínica de anos atrás.
    """
    fichas = ConfirmacaoDiagnostico.objects.filter(pessoa=OuterRef("pk")).order_by(
        *ORDEM_FICHA_QUE_DEFINE
    )
    return Subquery(fichas.values(campo)[:1])


def _filtro_de_idade(metodo: str) -> NumberFilter:
    # Idade é inteira e não negativa: "25.5" ou "-1" viram 400, não um recorte estranho.
    return NumberFilter(method=metodo, min_value=0, max_digits=3, decimal_places=0)


class FiltroPessoa(FilterSet):  # type: ignore[misc]
    """Recortes da lista de pessoas.

    Os filtros clínicos (forma clínica, classificação, esquema, detecção e datas)
    olham só a **ficha que define a situação** — a mesma que decide o `status_geral`.
    """

    # --- Cadastro ---
    #: Recorte padrão de cada módulo do frontend (ex.: Vigilância abre em
    #: contatos, monitoramento e pós-alta).
    status_geral__in = ListaDeEscolhasFilter(
        field_name="status_geral", choices=Pessoa.StatusGeral.choices
    )
    sexo__in = ListaDeEscolhasFilter(field_name="sexo", choices=Pessoa.Sexo.choices)
    cor__in = ListaDeEscolhasFilter(field_name="cor", choices=Pessoa.Cor.choices)
    idade_min = _filtro_de_idade("filtrar_idade_min")
    idade_max = _filtro_de_idade("filtrar_idade_max")
    farmacia_ativa = BooleanFilter(method="filtrar_farmacia_ativa")
    somente_pacientes = BooleanFilter(method="filtrar_somente_pacientes")

    # --- Território ---
    unidade__in = ListaDeUUIDsFilter(field_name="unidade")
    bairro = CharFilter(lookup_expr="unaccent__icontains")
    municipio = CharFilter(lookup_expr="unaccent__icontains")
    acs_referencia = CharFilter(lookup_expr="unaccent__icontains")

    # --- Ficha SINAN que define a situação ---
    forma_clinica__in = ListaDeEscolhasFilter(
        choices=ConfirmacaoDiagnostico.FormaClinica.choices, method="filtrar_ficha"
    )
    classificacao_operacional__in = ListaDeEscolhasFilter(
        choices=ConfirmacaoDiagnostico.ClassificacaoOperacional.choices,
        method="filtrar_ficha",
    )
    esquema_terapeutico__in = ListaDeEscolhasFilter(
        choices=ConfirmacaoDiagnostico.EsquemaTerapeutico.choices, method="filtrar_ficha"
    )
    modo_deteccao__in = ListaDeEscolhasFilter(
        choices=ConfirmacaoDiagnostico.ModoDeteccao.choices, method="filtrar_ficha"
    )
    notificacao_de = DateFilter(method="filtrar_data_da_ficha")
    notificacao_ate = DateFilter(method="filtrar_data_da_ficha")
    alta_de = DateFilter(method="filtrar_data_da_ficha")
    alta_ate = DateFilter(method="filtrar_data_da_ficha")

    # --- Tratamento ---
    alerta_pqt__in = ListaDeEscolhasFilter(
        choices=SITUACOES_ALERTA_PQT, method="filtrar_alerta_pqt"
    )

    class Meta:
        model = Pessoa
        fields = ("status_geral", "sexo", "unidade", "gestante")

    def filtrar_farmacia_ativa(
        self, queryset: QuerySet[Pessoa], nome: str, valor: bool
    ) -> QuerySet[Pessoa]:
        if not valor:
            return queryset
        return queryset.filter(
            Q(status_geral=Pessoa.StatusGeral.EM_TRATAMENTO)
            | Q(reacoes_hansenicas__data_fim__isnull=True, reacoes_hansenicas__isnull=False)
        ).distinct()

    def filtrar_somente_pacientes(
        self, queryset: QuerySet[Pessoa], nome: str, valor: bool
    ) -> QuerySet[Pessoa]:
        if not valor:
            return queryset
        return queryset.exclude(
            status_geral__in=(Pessoa.StatusGeral.CONTATO, Pessoa.StatusGeral.MONITORAMENTO)
        )

    def filtrar_idade_min(
        self, queryset: QuerySet[Pessoa], nome: str, valor: Decimal
    ) -> QuerySet[Pessoa]:
        # idade >= N  <=>  nasceu até hoje menos N anos.
        limite = subtrair_anos(timezone.localdate(), int(valor))
        return queryset.filter(data_nascimento__lte=limite)

    def filtrar_idade_max(
        self, queryset: QuerySet[Pessoa], nome: str, valor: Decimal
    ) -> QuerySet[Pessoa]:
        # idade <= M  <=>  ainda não completou M + 1 anos.
        limite = subtrair_anos(timezone.localdate(), int(valor) + 1)
        return queryset.filter(data_nascimento__gt=limite)

    def filtrar_ficha(
        self, queryset: QuerySet[Pessoa], nome: str, valor: list[str]
    ) -> QuerySet[Pessoa]:
        campo = nome.removesuffix("__in")
        apelido = f"ficha_{campo}"
        return queryset.alias(**{apelido: _da_ficha_que_define(campo)}).filter(
            **{f"{apelido}__in": valor}
        )

    def filtrar_data_da_ficha(
        self, queryset: QuerySet[Pessoa], nome: str, valor: date
    ) -> QuerySet[Pessoa]:
        prefixo, sentido = nome.split("_")
        campo = {"notificacao": "data_notificacao", "alta": "data_alta"}[prefixo]
        lookup = "gte" if sentido == "de" else "lte"
        # Apelido por parâmetro: "de" e "até" juntos não podem disputar o mesmo nome.
        return queryset.alias(**{nome: _da_ficha_que_define(campo)}).filter(
            **{f"{nome}__{lookup}": valor}
        )

    def filtrar_alerta_pqt(
        self, queryset: QuerySet[Pessoa], nome: str, valor: list[str]
    ) -> QuerySet[Pessoa]:
        # A cor sai de `tasks.levantar_alertas_pqt`, a mesma função do dashboard: a
        # regra dos 21/29 dias não é reescrita aqui.
        pessoas = {a["id_pessoa"] for a in levantar_alertas_pqt() if a["situacao"] in valor}
        return queryset.filter(pk__in=pessoas)


class FiltroTriagem(FilterSet):  # type: ignore[misc]
    """Recortes da fila da recepção."""

    desfecho__in = ListaDeEscolhasFilter(
        field_name="desfecho", choices=AtendimentoTriagem.Desfecho.choices
    )
    origem_encaminhamento__in = ListaDeEscolhasFilter(
        field_name="origem_encaminhamento",
        choices=AtendimentoTriagem.OrigemEncaminhamento.choices,
    )

    class Meta:
        model = AtendimentoTriagem
        fields = {
            "pessoa": ["exact"],
            "desfecho": ["exact"],
            "origem_encaminhamento": ["exact"],
            # A fila do dia e a consulta mais frequente da recepcao.
            "data_hora_atendimento": ["date", "date__gte", "date__lte"],
        }


#: Valor de filtro para "campo ainda em branco" — o teste rápido não feito, a conduta
#: não registrada. No banco é string vazia, que não passa numa URL como escolha.
SEM_REGISTRO = "SEM_REGISTRO"


def _escolhas_ou_vazio(choices: list[tuple[str, str]], rotulo: str) -> list[tuple[str, str]]:
    return [*choices, (SEM_REGISTRO, rotulo)]


class FiltroContato(FilterSet):  # type: ignore[misc]
    """Recortes da árvore de contatos de todos os pacientes (busca ativa da Vigilância)."""

    tipo_contato__in = ListaDeEscolhasFilter(
        field_name="tipo_contato", choices=PossuiContato.TipoContato.choices
    )
    grau_parentesco__in = ListaDeEscolhasFilter(
        field_name="grau_parentesco", choices=PossuiContato.GrauParentesco.choices
    )
    resultado_teste_rapido__in = ListaDeEscolhasFilter(
        choices=_escolhas_ou_vazio(PossuiContato.ResultadoTesteRapido.choices, "Sem teste"),
        method="filtrar_com_vazio",
    )
    desfecho_conduta__in = ListaDeEscolhasFilter(
        choices=_escolhas_ou_vazio(PossuiContato.DesfechoConduta.choices, "Sem conduta"),
        method="filtrar_com_vazio",
    )
    contato__status_geral__in = ListaDeEscolhasFilter(
        field_name="contato__status_geral", choices=Pessoa.StatusGeral.choices
    )
    teste_de = DateFilter(field_name="data_teste_rapido", lookup_expr="gte")
    teste_ate = DateFilter(field_name="data_teste_rapido", lookup_expr="lte")

    class Meta:
        model = PossuiContato
        fields = (
            "paciente_indice",
            "contato",
            "tipo_contato",
            "grau_parentesco",
            "resultado_teste_rapido",
            "desfecho_conduta",
        )

    def filtrar_com_vazio(
        self, queryset: QuerySet[PossuiContato], nome: str, valor: list[str]
    ) -> QuerySet[PossuiContato]:
        campo = nome.removesuffix("__in")
        return queryset.filter(**{f"{campo}__in": ["" if v == SEM_REGISTRO else v for v in valor]})
