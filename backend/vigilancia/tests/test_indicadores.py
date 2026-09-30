"""Testes dos indicadores do Dashboard.

Porcentagem errada num painel epidemiológico não quebra nada — só convence a equipe
de algo falso. Por isso cada fórmula do MS tem teste com numerador e denominador
conferidos à mão, e as pendências que dependem de regra clínica são comparadas com a
própria regra (a farmácia), não com uma cópia dela.
"""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Any

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.ans import ficha_em_branco
from vigilancia.farmacia import avaliar_dispensacao
from vigilancia.indicadores import (
    JANELA_ANS_DIAGNOSTICO_DIAS,
    aniversario,
    indicadores_ms,
    pendencias_operacionais,
)
from vigilancia.models import (
    AcompanhamentoPosAlta,
    AvaliacaoNeurologica,
    ConfirmacaoDiagnostico,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
    UnidadeSaude,
    ValidacaoPlanejamentoFamiliar,
)

HOJE = timezone.localdate()
INICIO = HOJE - timedelta(days=364)

Ficha = ConfirmacaoDiagnostico


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def pessoa(
    unidade: UnidadeSaude,
    nome: str,
    *,
    idade: int = 40,
    sexo: str = Pessoa.Sexo.MASCULINO,
    status: str = Pessoa.StatusGeral.EM_TRATAMENTO,
) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=HOJE - timedelta(days=365 * idade + 30),
        sexo=sexo,
        unidade=unidade,
        status_geral=status,
    )


def ficha(
    p: Pessoa,
    *,
    notificacao: date | None = None,
    alta: date | None = None,
    tipo_alta: str = "",
    epidemiologica: str = Ficha.ClassificacaoEpidemiologica.CASO_NOVO,
) -> ConfirmacaoDiagnostico:
    return Ficha.objects.create(
        pessoa=p,
        data_notificacao=notificacao or HOJE - timedelta(days=30),
        forma_clinica=Ficha.FormaClinica.DIMORFA,
        classificacao_operacional=Ficha.ClassificacaoOperacional.MB,
        esquema_terapeutico=Ficha.EsquemaTerapeutico.PQT_MB,
        modo_deteccao=Ficha.ModoDeteccao.ENCAMINHAMENTO,
        classificacao_epidemiologica=epidemiologica,
        data_alta=alta,
        tipo_alta=tipo_alta,
    )


def ans_grau_2(p: Pessoa, quando: date) -> AvaliacaoNeurologica:
    mapas: dict[str, Any] = ficha_em_branco()
    mapas["mapa_rosto_olhos"]["olhos"]["direito"]["triquiase"] = True
    return AvaliacaoNeurologica.objects.create(
        pessoa=p,
        momento_avaliacao=AvaliacaoNeurologica.MomentoAvaliacao.INICIAL,
        data_hora_avaliacao_neurologica=timezone.make_aware(datetime.combine(quando, time(9))),
        mapa_rosto_olhos=mapas["mapa_rosto_olhos"],
    )


def por_chave(lista: list[dict[str, Any]], chave: str) -> dict[str, Any]:
    return next(item for item in lista if item["chave"] == chave)


# ------------------------------------------------------------- indicadores MS


def test_cura_e_abandono_excluem_transferencia_e_erro_de_diagnostico(
    unidade: UnidadeSaude,
) -> None:
    alta = HOJE - timedelta(days=10)
    A = Ficha.TipoAlta  # noqa: N806
    for i, tipo in enumerate(
        [A.CURA, A.CURA, A.CURA, A.ABANDONO, A.TRANSFERENCIA, A.ERRO_DIAGNOSTICO]
    ):
        ficha(pessoa(unidade, f"P{i}"), alta=alta, tipo_alta=tipo)

    resultado = indicadores_ms(INICIO, HOJE)

    cura = por_chave(resultado, "cura")
    assert (cura["numerador"], cura["denominador"], cura["valor"]) == (3, 4, 75.0)
    abandono = por_chave(resultado, "abandono")
    assert (abandono["numerador"], abandono["denominador"], abandono["valor"]) == (1, 4, 25.0)


def test_denominador_zero_e_sem_dados_e_nao_zero_por_cento(unidade: UnidadeSaude) -> None:
    for indicador in indicadores_ms(INICIO, HOJE):
        assert indicador["valor"] is None
        assert indicador["denominador"] == 0


def test_gif_no_diagnostico_usa_so_a_ans_inicial_dentro_da_janela(unidade: UnidadeSaude) -> None:
    notificacao = HOJE - timedelta(days=30)

    avaliado = pessoa(unidade, "Avaliado")
    ficha(avaliado, notificacao=notificacao)
    ans_grau_2(avaliado, notificacao + timedelta(days=3))

    # ANS antiga, de outro episódio: não pode ser herdada por este caso novo.
    fora_da_janela = pessoa(unidade, "Fora da janela")
    ficha(fora_da_janela, notificacao=notificacao)
    ans_grau_2(fora_da_janela, notificacao - timedelta(days=JANELA_ANS_DIAGNOSTICO_DIAS + 1))

    # Recidiva não é caso novo: fica fora dos dois indicadores.
    recidiva = pessoa(unidade, "Recidiva")
    ficha(
        recidiva, notificacao=notificacao, epidemiologica=Ficha.ClassificacaoEpidemiologica.RECIDIVA
    )
    ans_grau_2(recidiva, notificacao)

    resultado = indicadores_ms(INICIO, HOJE)

    avaliados = por_chave(resultado, "gif_avaliado")
    assert (avaliados["numerador"], avaliados["denominador"]) == (1, 2)
    gif2 = por_chave(resultado, "gif2_diagnostico")
    assert (gif2["numerador"], gif2["denominador"], gif2["valor"]) == (1, 1, 100.0)


def test_menores_de_15_contam_pela_idade_na_notificacao(unidade: UnidadeSaude) -> None:
    ficha(pessoa(unidade, "Criança", idade=10))
    ficha(pessoa(unidade, "Adulto", idade=40))

    menores = por_chave(indicadores_ms(INICIO, HOJE), "menores_15")

    assert (menores["numerador"], menores["denominador"]) == (1, 2)


def test_contato_examinado_tem_teste_rapido_registrado(unidade: UnidadeSaude) -> None:
    indice = pessoa(unidade, "Índice")
    ficha(indice)
    for nome, resultado in [
        ("Testado", PossuiContato.ResultadoTesteRapido.NAO_REAGENTE),
        ("Sem teste", ""),
    ]:
        PossuiContato.objects.create(
            paciente_indice=indice,
            contato=pessoa(unidade, nome, status=Pessoa.StatusGeral.CONTATO),
            grau_parentesco=PossuiContato.GrauParentesco.FILHO,
            tipo_contato=PossuiContato.TipoContato.DOMICILIAR,
            resultado_teste_rapido=resultado,
        )

    examinados = por_chave(indicadores_ms(INICIO, HOJE), "contatos_examinados")

    assert (examinados["numerador"], examinados["denominador"]) == (1, 2)


# ------------------------------------------------------------------ pendências


def test_pendencia_de_talidomida_e_a_mesma_decisao_da_farmacia(unidade: UnidadeSaude) -> None:
    bloqueada = pessoa(unidade, "Bloqueada", sexo=Pessoa.Sexo.FEMININO, idade=30)
    validada = pessoa(unidade, "Validada", sexo=Pessoa.Sexo.FEMININO, idade=30)
    for p in (bloqueada, validada):
        ficha(p)
        ReacaoHansenica.objects.create(
            pessoa=p,
            tipo_reacao=ReacaoHansenica.TipoReacao.TIPO_2,
            medicacao=ReacaoHansenica.Medicacao.TALIDOMIDA,
            data_inicio=HOJE - timedelta(days=20),
        )
    ValidacaoPlanejamentoFamiliar.objects.create(
        pessoa=validada,
        mes_referencia=HOJE.replace(day=1),
        resultado_beta_hcg=ValidacaoPlanejamentoFamiliar.ResultadoBetaHcg.NEGATIVO,
        data_anticoncepcional=HOJE,
    )

    nomes = {
        i["nome"]
        for i in por_chave(pendencias_operacionais(HOJE), "teratogenico_sem_validacao")["itens"]
    }

    assert nomes == {"Bloqueada"}
    assert avaliar_dispensacao(bloqueada, HOJE).liberado is False
    assert avaliar_dispensacao(validada, HOJE).liberado is True


@pytest.mark.parametrize(("dias_antes_do_aniversario", "vencido"), [(0, True), (1, False)])
def test_pos_alta_vence_no_aniversario_da_alta(
    unidade: UnidadeSaude, dias_antes_do_aniversario: int, vencido: bool
) -> None:
    alta = aniversario(HOJE, -1) + timedelta(days=dias_antes_do_aniversario)
    curado = pessoa(unidade, "Curado", status=Pessoa.StatusGeral.POS_ALTA)
    ficha(curado, notificacao=alta - timedelta(days=365), alta=alta, tipo_alta=Ficha.TipoAlta.CURA)

    pendentes = por_chave(pendencias_operacionais(HOJE), "pos_alta_vencido")

    assert (pendentes["total"] == 1) is vencido


def test_pos_alta_registrado_nao_fica_pendente(unidade: UnidadeSaude) -> None:
    alta = aniversario(HOJE, -1)
    curado = pessoa(unidade, "Curado", status=Pessoa.StatusGeral.POS_ALTA)
    f = ficha(
        curado, notificacao=alta - timedelta(days=365), alta=alta, tipo_alta=Ficha.TipoAlta.CURA
    )
    AcompanhamentoPosAlta.objects.create(confirmacao=f, ano_acompanhamento=1)

    assert por_chave(pendencias_operacionais(HOJE), "pos_alta_vencido")["total"] == 0


# -------------------------------------------------------------------- endpoint


@pytest.fixture
def cliente(db: None) -> Client:
    User.objects.create_user("painel", password="x")
    c = Client(headers={"accept": "application/json"})
    assert c.login(username="painel", password="x")
    return c


def test_painel_padrao_cobre_os_ultimos_12_meses(cliente: Client) -> None:
    resposta = cliente.get("/api/indicadores/")

    assert resposta.status_code == 200
    periodo = resposta.json()["periodo"]
    assert periodo["fim"] == HOJE.isoformat()
    assert periodo["inicio"] == (aniversario(HOJE, -1) + timedelta(days=1)).isoformat()


@pytest.mark.parametrize(
    "consulta",
    ["?periodo=ano", "?inicio=2026-13-01", f"?inicio={HOJE.isoformat()}&fim=2020-01-01"],
)
def test_periodo_invalido_e_recusado(cliente: Client, consulta: str) -> None:
    assert cliente.get(f"/api/indicadores/{consulta}").status_code == 400
