"""Regras de transição de estado do paciente.

Ficam fora das views de propósito: a mesma transição precisa valer seja qual for a
porta por onde o dado entra — API, Django Admin, importação ou teste. View é
transporte, não é lugar de decidir o rumo clínico de uma pessoa.
"""

from __future__ import annotations

from datetime import date

from django.db.models import F, OrderBy

from vigilancia.models import (
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    MonitoramentoContato,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
)

#: Situações em que a triagem ainda pode decidir o rumo da pessoa.
#:
#: Quem já está em tratamento, em vigilância ou monitoramento de contato, ou em
#: controle pós-alta **não retrocede** por causa de um desfecho de recepção. Um
#: paciente em PQT que chega com uma queixa descartada continua em PQT; rebaixá-lo
#: para "descartado" o apagaria do motor de alertas e o mandaria para o abandono
#: silencioso. Pelo mesmo motivo, um contato descartado no balcão sairia da
#: vigilância da casa do paciente índice.
STATUS_ABERTOS_A_TRIAGEM = frozenset(
    {
        Pessoa.StatusGeral.SUSPEITO,
        Pessoa.StatusGeral.DESCARTADO,
    }
)


def aplicar_desfecho_triagem(triagem: AtendimentoTriagem) -> bool:
    """Ajusta o `status_geral` da pessoa conforme o desfecho da triagem.

    O caso descartado **permanece no banco**. A triagem não é apagada nem
    escondida: ela continua contando como produtividade do serviço. O que muda é
    apenas o status da pessoa, que a tira da lista de pacientes ativos.

    Returns:
        `True` se o status mudou, `False` se nada precisou ser feito.
    """
    pessoa = triagem.pessoa
    if pessoa.status_geral not in STATUS_ABERTOS_A_TRIAGEM:
        return False

    novo_status = (
        Pessoa.StatusGeral.DESCARTADO
        if triagem.desfecho == AtendimentoTriagem.Desfecho.DESCARTADO
        else Pessoa.StatusGeral.SUSPEITO
    )
    if pessoa.status_geral == novo_status:
        return False

    pessoa.status_geral = novo_status
    pessoa.save(update_fields=["status_geral"])
    return True


#: Para onde cada tipo de alta leva a situação da pessoa no ambulatório.
#:
#: `CURA` abre o controle quinquenal; `ERRO_DIAGNOSTICO` devolve a pessoa à condição
#: de descartada. Os três últimos existem para a lista de pacientes dizer a verdade:
#: alguém que faleceu não pode continuar aparecendo como "em tratamento".
SITUACAO_POR_TIPO_DE_ALTA: dict[str, str] = {
    ConfirmacaoDiagnostico.TipoAlta.CURA: Pessoa.StatusGeral.POS_ALTA,
    ConfirmacaoDiagnostico.TipoAlta.ERRO_DIAGNOSTICO: Pessoa.StatusGeral.DESCARTADO,
    ConfirmacaoDiagnostico.TipoAlta.ABANDONO: Pessoa.StatusGeral.ABANDONO,
    ConfirmacaoDiagnostico.TipoAlta.OBITO: Pessoa.StatusGeral.OBITO,
    ConfirmacaoDiagnostico.TipoAlta.TRANSFERENCIA: Pessoa.StatusGeral.TRANSFERIDO,
}


def situacao_do_tratamento(confirmacao: ConfirmacaoDiagnostico) -> str:
    """Situação que uma confirmação implica para a pessoa."""
    if confirmacao.data_alta is None:
        return Pessoa.StatusGeral.EM_TRATAMENTO
    return SITUACAO_POR_TIPO_DE_ALTA.get(
        confirmacao.tipo_alta, Pessoa.StatusGeral.POS_ALTA
    )


#: Ordem em que a ficha que define a situação fica em primeiro lugar.
#:
#: `data_alta` decrescente com nulos primeiro põe as fichas abertas à frente; entre
#: elas vale a notificação mais recente, e entre as encerradas, a alta mais recente.
#: `criado_em` desempata. É uma constante, e não um detalhe da função abaixo, porque
#: o filtro da lista de pessoas (`filtros.py`) precisa escolher a mesma ficha dentro
#: de uma subquery — duas cópias desta ordem divergiriam em silêncio.
ORDEM_FICHA_QUE_DEFINE: tuple[OrderBy | str, ...] = (
    F("data_alta").desc(nulls_first=True),
    "-data_notificacao",
    "-criado_em",
)


def confirmacao_que_define_a_situacao(pessoa: Pessoa) -> ConfirmacaoDiagnostico | None:
    """Qual das fichas da pessoa manda na situação atual dela.

    **Tratamento em curso sempre vence.** Uma pessoa acumula notificações ao longo da
    vida — quem teve recidiva carrega a ficha antiga encerrada e a nova aberta — e o
    que descreve a situação de hoje é a que ainda está aberta, não a mais recente por
    data.

    A primeira versão desta função ordenava por `-data_notificacao, -id_confirmacao`.
    Parecia razoável e estava errada: duas notificações no mesmo dia caem no desempate
    por UUID, que não tem ordem cronológica nenhuma. Na prática a ficha antiga vencia
    e o paciente em recidiva continuava marcado como pós-alta.

    Entre fichas todas encerradas, vale a de alta mais recente — o último desfecho.
    O desempate final é `criado_em`, porque duas altas podem cair no mesmo dia.
    """
    return pessoa.confirmacoes_diagnostico.order_by(*ORDEM_FICHA_QUE_DEFINE).first()


def aplicar_situacao_do_tratamento(pessoa: Pessoa) -> bool:
    """Recalcula o `status_geral` a partir da ficha que define a situação.

    Returns:
        `True` se o status mudou.
    """
    confirmacao = confirmacao_que_define_a_situacao(pessoa)
    if confirmacao is None:
        return False

    novo_status = situacao_do_tratamento(confirmacao)
    if pessoa.status_geral == novo_status:
        return False

    pessoa.status_geral = novo_status
    pessoa.save(update_fields=["status_geral"])
    return True


#: Janela que separa reação de recidiva, conforme a Fase 5 do minimundo.
ANOS_ATE_RECIDIVA: int = 5


#: Situações de onde o teste reagente leva ao monitoramento preventivo: o contato
#: cadastrado pela árvore (`CONTATO`) e o que entrou antes pela recepção (`SUSPEITO`).
STATUS_QUE_ENTRAM_EM_MONITORAMENTO = frozenset(
    {
        Pessoa.StatusGeral.CONTATO,
        Pessoa.StatusGeral.SUSPEITO,
    }
)

#: Situações de contato de onde o sintoma clínico devolve a pessoa à triagem. Vale
#: também para o contato ainda não testado: quem adoece é investigado, reagente ou não.
STATUS_DE_CONTATO_EM_VIGILANCIA = frozenset(
    {
        Pessoa.StatusGeral.CONTATO,
        Pessoa.StatusGeral.MONITORAMENTO,
    }
)


def aplicar_resultado_teste_rapido(vinculo: PossuiContato) -> bool:
    """Coloca o contato em monitoramento preventivo quando o teste é reagente.

    **Reagente não faz paciente.** O minimundo é explícito: o teste rápido reagente
    coloca o contato em vigilância contínua, e só o sintoma clínico o converte em
    paciente ativo. Tratar reagente como doente encheria a coorte de tratamento com
    gente sem doença — e tiraria da equipe a capacidade de enxergar quem realmente
    adoeceu.
    """
    contato = vinculo.contato
    if vinculo.resultado_teste_rapido != PossuiContato.ResultadoTesteRapido.REAGENTE:
        return False
    if contato.status_geral not in STATUS_QUE_ENTRAM_EM_MONITORAMENTO:
        # Quem já é paciente, já teve alta ou já está monitorado não retrocede.
        return False

    contato.status_geral = Pessoa.StatusGeral.MONITORAMENTO
    contato.save(update_fields=["status_geral"])
    return True


def converter_contato_com_sintomas(monitoramento: MonitoramentoContato) -> bool:
    """Devolve à triagem o contato que passou a apresentar sintomas.

    Este é o único caminho de conversão: o contato em vigilância ou monitorado vira
    `SUSPEITO` e entra na fila de investigação como qualquer outro. O diagnóstico
    continua sendo decidido na avaliação clínica, não aqui.
    """
    pessoa = monitoramento.pessoa
    if not monitoramento.apresentou_sintomas:
        return False
    if pessoa.status_geral not in STATUS_DE_CONTATO_EM_VIGILANCIA:
        return False

    pessoa.status_geral = Pessoa.StatusGeral.SUSPEITO
    pessoa.save(update_fields=["status_geral"])
    return True


def classificar_reacao(pessoa: Pessoa, data_inicio: date) -> str:
    """Distingue Tratamento de Reação de Recidiva pela distância até a alta.

    Sintomas em até 5 anos após a cura são reação ao tratamento já feito; depois
    disso, a hipótese é de doença nova, que exige notificação SINAN própria. Sem alta
    anterior — paciente ainda em tratamento — é reação, não recidiva.
    """
    ultima_alta = (
        pessoa.confirmacoes_diagnostico.filter(
            data_alta__isnull=False,
            tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA,
        )
        .order_by("-data_alta")
        .values_list("data_alta", flat=True)
        .first()
    )
    if ultima_alta is None:
        return ReacaoHansenica.Classificacao.TRATAMENTO_REACAO

    limite = ultima_alta.replace(year=ultima_alta.year + ANOS_ATE_RECIDIVA)
    if data_inicio <= limite:
        return ReacaoHansenica.Classificacao.TRATAMENTO_REACAO
    return ReacaoHansenica.Classificacao.RECIDIVA
