"""Indicadores do Dashboard.

Tudo o que o painel mostra é calculado aqui — o frontend só desenha. Cada bloco é
uma função pura sobre um período (`inicio`, `fim`, inclusivos), exceto as pendências,
que são sempre "hoje": uma pendência não deixa de existir porque o filtro de período
mudou.

Regras que já existem **não** são reimplementadas: a pendência de talidomida pergunta
a `farmacia.avaliar_dispensacao`, e a da PQT sai de `tasks.levantar_alertas_pqt` —
o dashboard e a farmácia não podem discordar sobre quem está bloqueado ou atrasado.

Os indicadores do Ministério da Saúde devolvem numerador, denominador e a fórmula
usada, para que a tela mostre de onde veio cada porcentagem.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable
from datetime import date, timedelta
from typing import Any, Final

from django.db.models import Count, Exists, OuterRef, Q, QuerySet
from django.utils import timezone

from vigilancia.farmacia import avaliar_dispensacao, reacoes_teratogenicas_ativas
from vigilancia.models import (
    AcompanhamentoPosAlta,
    AtendimentoMultidisciplinar,
    AtendimentoTriagem,
    AvaliacaoClinica,
    AvaliacaoNeurologica,
    ConfirmacaoDiagnostico,
    InvestigacaoLaboratorial,
    MonitoramentoContato,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
    RegistroDose,
)
from vigilancia.tasks import SITUACAO_AMARELO, SITUACAO_VERMELHO, levantar_alertas_pqt

#: A ANS "do diagnóstico" é a de momento INICIAL feita até esta distância da
#: notificação. Sem a janela, a recidiva de quem foi avaliado anos atrás herdaria o
#: GIF daquele primeiro episódio.
JANELA_ANS_DIAGNOSTICO_DIAS: Final = 90

#: O controle pós-alta por cura é anual, por cinco anos (`ano_acompanhamento` 1–5).
ANOS_CONTROLE_POS_ALTA: Final = 5

#: Faixas etárias na data da notificação. Menores de 15 anos são separados porque
#: caso nessa idade é o sinal de transmissão ativa que o MS acompanha.
FAIXAS_ETARIAS: Final[tuple[tuple[str, int, int], ...]] = (
    ("0-14", 0, 14),
    ("15-29", 15, 29),
    ("30-44", 30, 44),
    ("45-59", 45, 59),
    ("60+", 60, 200),
)

#: Quantas linhas das distribuições abertas (bairro, UBS) vão para o gráfico.
LIMITE_RANKING: Final = 10

#: Teto da lista nominal de cada pendência; o total continua exato.
LIMITE_ITENS_PENDENCIA: Final = 100

Distribuicao = list[dict[str, Any]]

# Apelidos curtos para os domínios mais citados nas agregações.
Ficha = ConfirmacaoDiagnostico
TipoAlta = ConfirmacaoDiagnostico.TipoAlta
ResultadoTeste = PossuiContato.ResultadoTesteRapido


# --------------------------------------------------------------------- utilidades


def idade_em(nascimento: date, quando: date) -> int:
    return (
        quando.year
        - nascimento.year
        - ((quando.month, quando.day) < (nascimento.month, nascimento.day))
    )


def aniversario(inicio: date, anos: int) -> date:
    """`inicio` somado de `anos` anos; 29/02 cai em 28/02 nos anos não bissextos."""
    try:
        return inicio.replace(year=inicio.year + anos)
    except ValueError:
        return inicio.replace(year=inicio.year + anos, day=28)


def proxima_baciloscopia(ficha: ConfirmacaoDiagnostico) -> date | None:
    """Data de repetição: na alta e, enquanto positiva, um ano após o último exame."""
    if ficha.data_alta is None or ficha.tipo_alta != TipoAlta.CURA:
        return None
    ultimo = ficha.data_alta
    positivo = None if ficha.baciloscopia_alta is None else ficha.baciloscopia_alta > 0
    for acompanhamento in sorted(
        ficha.acompanhamentos_pos_alta.all(), key=lambda a: (a.data_avaliacao, a.ano_acompanhamento)
    ):
        if acompanhamento.data_avaliacao < ficha.data_alta:
            continue
        if (
            acompanhamento.resultado_baciloscopia
            == AcompanhamentoPosAlta.ResultadoBaciloscopia.NEGATIVA
        ):
            positivo = False
            ultimo = acompanhamento.data_avaliacao
        elif (
            acompanhamento.resultado_baciloscopia
            == AcompanhamentoPosAlta.ResultadoBaciloscopia.POSITIVA
        ):
            positivo = True
            ultimo = acompanhamento.data_avaliacao
    if positivo is True:
        return aniversario(ultimo, 1)
    if (
        positivo is None
        and ficha.baciloscopia_diagnostico is not None
        and ficha.baciloscopia_diagnostico > 0
    ):
        return ficha.data_alta
    return None


def proporcao(numerador: int, denominador: int) -> float | None:
    """Porcentagem com uma casa. Denominador zero é "sem dados", não 0%."""
    if denominador == 0:
        return None
    return round(100 * numerador / denominador, 1)


def distribuir(
    contagem: Counter[str], rotulos: Iterable[tuple[str, str]] | None = None
) -> Distribuicao:
    """Contagem em lista `{chave, rotulo, total}`.

    Com `rotulos` (um domínio fechado), toda opção aparece, inclusive as zeradas, na
    ordem do domínio — o gráfico fica estável entre períodos. Sem eles (bairro, UBS),
    vira ranking decrescente limitado a `LIMITE_RANKING`.
    """
    if rotulos is not None:
        return [
            {"chave": chave, "rotulo": rotulo, "total": contagem.get(chave, 0)}
            for chave, rotulo in rotulos
        ]
    return [
        {"chave": chave, "rotulo": chave or "Não informado", "total": total}
        for chave, total in contagem.most_common(LIMITE_RANKING)
    ]


def contar_campo(queryset: QuerySet[Any], campo: str) -> Counter[str]:
    return Counter(
        {linha[campo]: linha["n"] for linha in queryset.values(campo).annotate(n=Count("pk"))}
    )


def meses_do_periodo(inicio: date, fim: date) -> list[str]:
    meses: list[str] = []
    atual = inicio.replace(day=1)
    while atual <= fim:
        meses.append(atual.strftime("%Y-%m"))
        atual = (atual + timedelta(days=32)).replace(day=1)
    return meses


def fichas_do_periodo(inicio: date, fim: date) -> QuerySet[ConfirmacaoDiagnostico]:
    return ConfirmacaoDiagnostico.objects.filter(
        data_notificacao__gte=inicio, data_notificacao__lte=fim
    ).select_related("pessoa", "pessoa__unidade")


def ans_do_diagnostico(ficha: ConfirmacaoDiagnostico) -> AvaliacaoNeurologica | None:
    """A ANS inicial mais próxima da notificação, dentro da janela.

    Ficha aberta sem nenhum segmento avaliado (GIF `None`) não conta: o grau não foi
    determinado, e contá-la inflaria "GIF avaliado".
    """
    janela = timedelta(days=JANELA_ANS_DIAGNOSTICO_DIAS)
    candidatas = [
        ans
        for ans in ficha.pessoa.avaliacoes_neurologicas.all()
        if ans.momento_avaliacao == AvaliacaoNeurologica.MomentoAvaliacao.INICIAL
        and ans.grau_incapacidade_maior is not None
        and abs(timezone.localdate(ans.data_hora_avaliacao_neurologica) - ficha.data_notificacao)
        <= janela
    ]
    if not candidatas:
        return None
    return min(
        candidatas,
        key=lambda ans: abs(
            timezone.localdate(ans.data_hora_avaliacao_neurologica) - ficha.data_notificacao
        ),
    )


# ------------------------------------------------------------ 1. epidemiológico


def perfil_epidemiologico(inicio: date, fim: date) -> dict[str, Any]:
    fichas = list(
        fichas_do_periodo(inicio, fim).prefetch_related("pessoa__avaliacoes_neurologicas")
    )

    faixa: Counter[str] = Counter()
    sexo: Counter[str] = Counter()
    bairro: Counter[str] = Counter()
    unidade: Counter[str] = Counter()
    gif: Counter[str] = Counter()
    serie: dict[str, Counter[str]] = {mes: Counter() for mes in meses_do_periodo(inicio, fim)}

    for ficha in fichas:
        pessoa = ficha.pessoa
        idade = idade_em(pessoa.data_nascimento, ficha.data_notificacao)
        faixa[next(rotulo for rotulo, de, ate in FAIXAS_ETARIAS if de <= idade <= ate)] += 1
        sexo[pessoa.sexo] += 1
        bairro[pessoa.bairro.strip()] += 1
        unidade[pessoa.unidade.nome_unidade] += 1
        serie[ficha.data_notificacao.strftime("%Y-%m")][ficha.classificacao_operacional] += 1
        if ficha.classificacao_epidemiologica == Ficha.ClassificacaoEpidemiologica.CASO_NOVO:
            ans = ans_do_diagnostico(ficha)
            gif["NAO_AVALIADO" if ans is None else str(ans.grau_incapacidade_maior)] += 1

    return {
        "total_notificacoes": len(fichas),
        "por_forma_clinica": distribuir(
            Counter(f.forma_clinica for f in fichas), Ficha.FormaClinica.choices
        ),
        "por_classificacao_operacional": distribuir(
            Counter(f.classificacao_operacional for f in fichas),
            Ficha.ClassificacaoOperacional.choices,
        ),
        "por_classificacao_epidemiologica": distribuir(
            Counter(f.classificacao_epidemiologica for f in fichas),
            Ficha.ClassificacaoEpidemiologica.choices,
        ),
        "por_modo_deteccao": distribuir(
            Counter(f.modo_deteccao for f in fichas), Ficha.ModoDeteccao.choices
        ),
        "por_sexo": distribuir(sexo, Pessoa.Sexo.choices),
        "por_faixa_etaria": distribuir(faixa, [(r, f"{r} anos") for r, _, _ in FAIXAS_ETARIAS]),
        "por_bairro": distribuir(bairro),
        "por_unidade": distribuir(unidade),
        "gif_no_diagnostico": distribuir(
            gif,
            [("0", "Grau 0"), ("1", "Grau 1"), ("2", "Grau 2"), ("NAO_AVALIADO", "Não avaliado")],
        ),
        "serie_mensal": [
            {"mes": mes, **{c: n[c] for c, _ in Ficha.ClassificacaoOperacional.choices}}
            for mes, n in serie.items()
        ],
    }


# ---------------------------------------------------------------- 2. desfechos


def desfechos_do_tratamento(inicio: date, fim: date) -> dict[str, Any]:
    altas = Ficha.objects.filter(data_alta__gte=inicio, data_alta__lte=fim)
    doses = RegistroDose.objects.filter(data_visita__gte=inicio, data_visita__lte=fim)
    reacoes = ReacaoHansenica.objects.filter(data_inicio__gte=inicio, data_inicio__lte=fim)

    return {
        "total_altas": altas.count(),
        "altas_por_tipo": distribuir(contar_campo(altas, "tipo_alta"), Ficha.TipoAlta.choices),
        "em_tratamento": Ficha.objects.filter(data_alta__isnull=True).count(),
        "doses_registradas": doses.count(),
        "doses_com_reacao_adversa": doses.filter(presenca_reacao_adversa=True).count(),
        "total_reacoes": reacoes.count(),
        "reacoes_por_tipo": distribuir(
            contar_campo(reacoes, "tipo_reacao"), ReacaoHansenica.TipoReacao.choices
        ),
        "reacoes_por_classificacao": distribuir(
            contar_campo(reacoes, "classificacao"), ReacaoHansenica.Classificacao.choices
        ),
        "reacoes_por_medicacao": distribuir(
            contar_campo(reacoes, "medicacao"), ReacaoHansenica.Medicacao.choices
        ),
    }


# --------------------------------------------------------------- 3. pendências


def item(pessoa: Pessoa, detalhe: str) -> dict[str, str]:
    return {"id_pessoa": str(pessoa.pk), "nome": pessoa.nome_completo, "detalhe": detalhe}


def pendencia(
    chave: str, titulo: str, descricao: str, itens: list[dict[str, str]], gravidade: str
) -> dict[str, Any]:
    return {
        "chave": chave,
        "titulo": titulo,
        "descricao": descricao,
        "gravidade": gravidade,
        "total": len(itens),
        "itens": itens[:LIMITE_ITENS_PENDENCIA],
    }


def pendencias_operacionais(hoje: date | None = None) -> list[dict[str, Any]]:
    hoje = hoje or timezone.localdate()
    alertas = levantar_alertas_pqt(hoje)
    pessoas = {
        str(p.pk): p for p in Pessoa.objects.filter(pk__in=[a["id_pessoa"] for a in alertas])
    }

    def fila(situacao: str) -> list[dict[str, str]]:
        return [
            item(pessoas[a["id_pessoa"]], f"{a['dias_desde_ultima_dose']} dias sem dose")
            for a in alertas
            if a["situacao"] == situacao
        ]

    # Talidomida: a mesma decisão que a farmácia toma no balcão.
    teratogenicas = []
    candidatas = Pessoa.objects.filter(
        arquivado_em__isnull=True,
        sexo=Pessoa.Sexo.FEMININO,
        reacoes_hansenicas__medicacao__in=ReacaoHansenica.MEDICACOES_TERATOGENICAS,
        reacoes_hansenicas__data_fim__isnull=True,
    ).distinct()
    for pessoa in candidatas:
        if not reacoes_teratogenicas_ativas(pessoa):
            continue
        decisao = avaliar_dispensacao(pessoa, hoje)
        if decisao.aplica_regra and not decisao.liberado:
            teratogenicas.append(item(pessoa, decisao.motivo))

    exames = [
        item(e.pessoa, f"{e.get_tipo_exame_display()} há {(hoje - e.data_solicitacao).days} dias")
        for e in InvestigacaoLaboratorial.objects.filter(
            status=InvestigacaoLaboratorial.Status.SOLICITADO, pessoa__arquivado_em__isnull=True
        )
        .select_related("pessoa")
        .order_by("data_solicitacao")
    ]

    reacoes = [
        item(
            r.pessoa,
            f"{r.get_tipo_reacao_display()} · {r.get_medicacao_display()} desde "
            f"{r.data_inicio.strftime('%d/%m/%Y')}",
        )
        for r in ReacaoHansenica.objects.filter(
            data_fim__isnull=True, pessoa__arquivado_em__isnull=True
        )
        .select_related("pessoa")
        .order_by("data_inicio")
    ]

    curados = ConfirmacaoDiagnostico.objects.filter(
        tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA, pessoa__arquivado_em__isnull=True
    ).select_related("pessoa")

    tem_ans_de_alta = AvaliacaoNeurologica.objects.filter(
        pessoa=OuterRef("pessoa"),
        momento_avaliacao=AvaliacaoNeurologica.MomentoAvaliacao.ALTA,
        data_hora_avaliacao_neurologica__date__gte=OuterRef("data_notificacao"),
    )
    sem_ans_alta = [
        item(c.pessoa, f"alta por cura em {c.data_alta.strftime('%d/%m/%Y')}")
        for c in curados.annotate(tem=Exists(tem_ans_de_alta)).filter(tem=False)
        if c.data_alta
    ]

    pos_alta_vencido = []
    baciloscopias_pendentes = []
    for ficha in curados.filter(pessoa__status_geral=Pessoa.StatusGeral.POS_ALTA).prefetch_related(
        "acompanhamentos_pos_alta"
    ):
        if ficha.data_alta is None:
            continue
        vencimento_exame = proxima_baciloscopia(ficha)
        if vencimento_exame is not None and vencimento_exame <= hoje:
            etapa = (
                "Baciloscopia da alta"
                if ficha.baciloscopia_alta is None and vencimento_exame == ficha.data_alta
                else "Baciloscopia anual"
            )
            baciloscopias_pendentes.append(
                item(ficha.pessoa, f"{etapa} — prevista para {vencimento_exame:%d/%m/%Y}")
            )
        feitos = {a.ano_acompanhamento for a in ficha.acompanhamentos_pos_alta.all()}
        for ano in range(1, ANOS_CONTROLE_POS_ALTA + 1):
            vencimento = aniversario(ficha.data_alta, ano)
            if vencimento > hoje:
                break
            if ano not in feitos:
                pos_alta_vencido.append(
                    item(
                        ficha.pessoa,
                        f"{ano}º ano vencido em {vencimento.strftime('%d/%m/%Y')}",
                    )
                )
                break

    sem_teste = [
        item(v.contato, f"contato de {v.paciente_indice.nome_completo}")
        for v in PossuiContato.objects.filter(
            resultado_teste_rapido="",
            contato__status_geral=Pessoa.StatusGeral.CONTATO,
            contato__arquivado_em__isnull=True,
            paciente_indice__arquivado_em__isnull=True,
        ).select_related("contato", "paciente_indice")
    ]

    return [
        pendencia(
            "pqt_vermelho",
            "Faltaram à dose da PQT",
            "29 dias ou mais sem dose supervisionada — busca ativa.",
            fila(SITUACAO_VERMELHO),
            "alta",
        ),
        pendencia(
            "teratogenico_sem_validacao",
            "Talidomida sem validação do mês",
            "Mulheres abaixo de 55 anos com medicamento teratogênico e dispensação bloqueada.",
            teratogenicas,
            "alta",
        ),
        pendencia(
            "pqt_amarelo",
            "Retorno da PQT se aproximando",
            "Entre o 21º e o 28º dia desde a última dose.",
            fila(SITUACAO_AMARELO),
            "media",
        ),
        pendencia(
            "baciloscopia_pendente",
            "Repetição da baciloscopia",
            "Exame da alta pendente ou repetição anual vencida após resultado positivo.",
            baciloscopias_pendentes,
            "media",
        ),
        pendencia(
            "pos_alta_vencido",
            "Controle pós-alta vencido",
            "Acompanhamento anual (5 anos após a cura) sem registro do ano vencido.",
            pos_alta_vencido,
            "media",
        ),
        pendencia(
            "exames_sem_laudo",
            "Exames sem laudo",
            "Solicitados e ainda sem resultado registrado.",
            exames,
            "media",
        ),
        pendencia(
            "cura_sem_ans_alta",
            "Alta por cura sem ANS de alta",
            "O GIF da alta não foi registrado.",
            sem_ans_alta,
            "baixa",
        ),
        pendencia(
            "reacoes_em_curso",
            "Reações hansênicas em curso",
            "Reações sem data de fim — acompanhar a medicação.",
            reacoes,
            "baixa",
        ),
        pendencia(
            "contatos_sem_teste",
            "Contatos sem teste rápido",
            "Contatos em vigilância que ainda não fizeram o teste.",
            sem_teste,
            "baixa",
        ),
    ]


# ------------------------------------------------------ 4. produção e contatos


def contatos_dos_casos(fichas: QuerySet[ConfirmacaoDiagnostico]) -> QuerySet[PossuiContato]:
    return PossuiContato.objects.filter(paciente_indice__in=fichas.values("pessoa")).annotate(
        monitorado=Exists(MonitoramentoContato.objects.filter(pessoa=OuterRef("contato")))
    )


def producao_e_contatos(inicio: date, fim: date) -> dict[str, Any]:
    triagens = AtendimentoTriagem.objects.filter(
        data_hora_atendimento__date__gte=inicio, data_hora_atendimento__date__lte=fim
    )
    multi = AtendimentoMultidisciplinar.objects.filter(
        data_atendimento__gte=inicio, data_atendimento__lte=fim
    )
    contatos = contatos_dos_casos(fichas_do_periodo(inicio, fim))

    return {
        "triagens": triagens.count(),
        "triagens_por_desfecho": distribuir(
            contar_campo(triagens, "desfecho"), AtendimentoTriagem.Desfecho.choices
        ),
        "triagens_por_origem": distribuir(
            contar_campo(triagens, "origem_encaminhamento"),
            AtendimentoTriagem.OrigemEncaminhamento.choices,
        ),
        "avaliacoes_clinicas": AvaliacaoClinica.objects.filter(
            data_hora_avaliacao_clinica__date__gte=inicio,
            data_hora_avaliacao_clinica__date__lte=fim,
        ).count(),
        "avaliacoes_neurologicas": AvaliacaoNeurologica.objects.filter(
            data_hora_avaliacao_neurologica__date__gte=inicio,
            data_hora_avaliacao_neurologica__date__lte=fim,
        ).count(),
        "atendimentos_multidisciplinares": multi.count(),
        "multidisciplinar_por_especialidade": distribuir(
            contar_campo(multi, "especialidade"),
            AtendimentoMultidisciplinar.Especialidade.choices,
        ),
        "contatos": {
            "registrados": contatos.count(),
            "testados": contatos.exclude(resultado_teste_rapido="").count(),
            "reagentes": contatos.filter(resultado_teste_rapido=ResultadoTeste.REAGENTE).count(),
            "em_monitoramento": contatos.filter(
                contato__status_geral=Pessoa.StatusGeral.MONITORAMENTO
            ).count(),
            "por_desfecho_conduta": distribuir(
                contar_campo(contatos.exclude(desfecho_conduta=""), "desfecho_conduta"),
                PossuiContato.DesfechoConduta.choices,
            ),
        },
    }


# ------------------------------------------------------------ indicadores MS


def indicador(
    chave: str, titulo: str, numerador: int, denominador: int, formula: str
) -> dict[str, Any]:
    return {
        "chave": chave,
        "titulo": titulo,
        "valor": proporcao(numerador, denominador),
        "numerador": numerador,
        "denominador": denominador,
        "formula": formula,
    }


def indicadores_ms(inicio: date, fim: date) -> list[dict[str, Any]]:

    altas = Ficha.objects.filter(data_alta__gte=inicio, data_alta__lte=fim)
    avaliaveis = altas.exclude(
        tipo_alta__in=(TipoAlta.TRANSFERENCIA, TipoAlta.ERRO_DIAGNOSTICO)
    ).count()
    curas = altas.filter(tipo_alta=TipoAlta.CURA).count()
    abandonos = altas.filter(tipo_alta=TipoAlta.ABANDONO).count()

    casos_novos = list(
        fichas_do_periodo(inicio, fim)
        .filter(classificacao_epidemiologica=Ficha.ClassificacaoEpidemiologica.CASO_NOVO)
        .prefetch_related("pessoa__avaliacoes_neurologicas")
    )
    ans_iniciais = [ans_do_diagnostico(f) for f in casos_novos]
    avaliados = [a for a in ans_iniciais if a is not None]
    gif2 = sum(1 for a in avaliados if a.grau_incapacidade_maior == 2)
    menores_15 = sum(
        1 for f in casos_novos if idade_em(f.pessoa.data_nascimento, f.data_notificacao) < 15
    )

    contatos = contatos_dos_casos(
        fichas_do_periodo(inicio, fim).filter(
            classificacao_epidemiologica=Ficha.ClassificacaoEpidemiologica.CASO_NOVO
        )
    )
    examinados = contatos.filter(~Q(resultado_teste_rapido="") | Q(monitorado=True)).count()

    coorte = (
        " Simplificação: o MS calcula por coorte de ano de diagnóstico; aqui, sobre as "
        "altas registradas no período."
    )
    return [
        indicador(
            "cura",
            "Proporção de cura",
            curas,
            avaliaveis,
            "Altas por cura ÷ altas no período, excluídas transferências e erros de "
            "diagnóstico." + coorte,
        ),
        indicador(
            "abandono",
            "Proporção de abandono",
            abandonos,
            avaliaveis,
            "Altas por abandono ÷ altas no período, excluídas transferências e erros de "
            "diagnóstico." + coorte,
        ),
        indicador(
            "gif_avaliado",
            "Casos novos com GIF avaliado no diagnóstico",
            len(avaliados),
            len(casos_novos),
            "Casos novos notificados no período com ANS inicial (até "
            f"{JANELA_ANS_DIAGNOSTICO_DIAS} dias da notificação) ÷ casos novos notificados.",
        ),
        indicador(
            "gif2_diagnostico",
            "Grau 2 de incapacidade no diagnóstico",
            gif2,
            len(avaliados),
            "Casos novos com GIF 2 na ANS inicial ÷ casos novos com GIF avaliado.",
        ),
        indicador(
            "contatos_examinados",
            "Contatos examinados",
            examinados,
            contatos.count(),
            "Contatos dos casos novos do período com teste rápido ou monitoramento "
            "registrado ÷ contatos registrados desses casos.",
        ),
        indicador(
            "menores_15",
            "Casos novos em menores de 15 anos",
            menores_15,
            len(casos_novos),
            "Casos novos com menos de 15 anos na notificação ÷ casos novos notificados.",
        ),
    ]


# -------------------------------------------------------------------- painel


def montar_painel(inicio: date, fim: date) -> dict[str, Any]:
    return {
        "periodo": {"inicio": inicio.isoformat(), "fim": fim.isoformat()},
        "gerado_em": timezone.localdate().isoformat(),
        "indicadores_ms": indicadores_ms(inicio, fim),
        "epidemiologico": perfil_epidemiologico(inicio, fim),
        "desfechos": desfechos_do_tratamento(inicio, fim),
        "producao": producao_e_contatos(inicio, fim),
        "pendencias": pendencias_operacionais(),
    }
