"""Testes da vigilância de longo prazo: contatos, reações e controle quinquenal.

A regra mais delicada aqui é a conversão do contato. O minimundo separa duas coisas
que é tentador confundir:

- **teste rápido reagente** coloca o contato em vigilância preventiva;
- **sintoma clínico** é o que o converte em suspeito e o devolve à triagem.

Tratar reagente como doente encheria a coorte de tratamento com gente sem doença, e
tiraria da equipe a capacidade de enxergar quem realmente adoeceu.
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.models import (
    AcompanhamentoPosAlta,
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    MonitoramentoContato,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
    UnidadeSaude,
)
from vigilancia.regras import (
    ANOS_ATE_RECIDIVA,
    aplicar_desfecho_triagem,
    aplicar_resultado_teste_rapido,
    classificar_reacao,
    converter_contato_com_sintomas,
)

HOJE = timezone.localdate()


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def nova(unidade: UnidadeSaude, nome: str, status: str = Pessoa.StatusGeral.SUSPEITO) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
        status_geral=status,
    )


def vincular(indice: Pessoa, contato: Pessoa, resultado: str = "") -> PossuiContato:
    return PossuiContato.objects.create(
        paciente_indice=indice,
        contato=contato,
        grau_parentesco=PossuiContato.GrauParentesco.CONJUGE,
        data_teste_rapido=HOJE if resultado else None,
        resultado_teste_rapido=resultado,
    )


# ------------------------------------------------------ Conversão do contato


def test_reagente_coloca_em_monitoramento_e_nao_em_tratamento(unidade: UnidadeSaude) -> None:
    """O erro que este teste existe para impedir: reagente virar paciente."""
    indice = nova(unidade, "Paciente Indice", Pessoa.StatusGeral.EM_TRATAMENTO)
    contato = nova(unidade, "Esposa Contato")

    vinculo = vincular(indice, contato, PossuiContato.ResultadoTesteRapido.REAGENTE)
    assert aplicar_resultado_teste_rapido(vinculo) is True

    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO
    assert contato.status_geral != Pessoa.StatusGeral.EM_TRATAMENTO


@pytest.mark.parametrize(
    "resultado",
    [
        PossuiContato.ResultadoTesteRapido.NAO_REAGENTE,
        PossuiContato.ResultadoTesteRapido.INCONCLUSIVO,
        "",
    ],
)
def test_nao_reagente_nao_muda_nada(unidade: UnidadeSaude, resultado: str) -> None:
    indice = nova(unidade, "Indice", Pessoa.StatusGeral.EM_TRATAMENTO)
    contato = nova(unidade, "Filho Contato")

    assert aplicar_resultado_teste_rapido(vincular(indice, contato, resultado)) is False
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.SUSPEITO


def test_monitorado_sem_sintomas_continua_monitorado(unidade: UnidadeSaude) -> None:
    contato = nova(unidade, "Contato Sem Sintoma", Pessoa.StatusGeral.MONITORAMENTO)

    monitoramento = MonitoramentoContato.objects.create(
        pessoa=contato,
        mes_acompanhamento=MonitoramentoContato.MesAcompanhamento.MES_3,
        apresentou_sintomas=False,
    )

    assert converter_contato_com_sintomas(monitoramento) is False
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO


def test_sintoma_devolve_o_contato_a_triagem(unidade: UnidadeSaude) -> None:
    """O único caminho de conversão, e ele para em `SUSPEITO`.

    O diagnóstico continua sendo decidido na avaliação clínica: a regra devolve a
    pessoa à fila de investigação, não a declara doente.
    """
    contato = nova(unidade, "Contato Com Sintoma", Pessoa.StatusGeral.MONITORAMENTO)

    monitoramento = MonitoramentoContato.objects.create(
        pessoa=contato,
        mes_acompanhamento=MonitoramentoContato.MesAcompanhamento.MES_6,
        apresentou_sintomas=True,
        conduta="Mancha hipocrômica no antebraço",
    )

    assert converter_contato_com_sintomas(monitoramento) is True
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.SUSPEITO


def test_fluxo_completo_do_contato_reagente(unidade: UnidadeSaude) -> None:
    """A verificação da Tarefa 4.7, ponta a ponta e sem cadastro novo."""
    indice = nova(unidade, "Indice PQT", Pessoa.StatusGeral.EM_TRATAMENTO)
    contato = nova(unidade, "Maria Coabitante")
    identificador = contato.pk

    aplicar_resultado_teste_rapido(
        vincular(indice, contato, PossuiContato.ResultadoTesteRapido.REAGENTE)
    )
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO

    # Três meses depois, sem sintoma: segue em vigilância.
    converter_contato_com_sintomas(
        MonitoramentoContato.objects.create(
            pessoa=contato, mes_acompanhamento=3, apresentou_sintomas=False
        )
    )
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO

    # Aos seis meses aparece sintoma: volta para a triagem.
    converter_contato_com_sintomas(
        MonitoramentoContato.objects.create(
            pessoa=contato, mes_acompanhamento=6, apresentou_sintomas=True
        )
    )
    contato.refresh_from_db()

    assert contato.status_geral == Pessoa.StatusGeral.SUSPEITO
    assert contato.pk == identificador, "converteu sem abrir cadastro novo"
    assert contato.monitoramentos.count() == 2, "histórico de vigilância preservado"


def test_regra_do_contato_vale_pela_api(unidade: UnidadeSaude) -> None:
    User.objects.create_user("vigilancia", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="vigilancia", password="x")

    indice = nova(unidade, "Indice API", Pessoa.StatusGeral.EM_TRATAMENTO)
    contato = nova(unidade, "Contato API")

    criado = cliente.post(
        "/api/contatos/",
        {
            "paciente_indice": str(indice.pk),
            "contato": str(contato.pk),
            "grau_parentesco": "FILHO",
            "resultado_teste_rapido": "REAGENTE",
            "desfecho_conduta": "VIGILANCIA_ATIVA",
        },
        content_type="application/json",
    )
    assert criado.status_code == 201, criado.content
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO

    cliente.post(
        "/api/monitoramentos-contato/",
        {"pessoa": str(contato.pk), "mes_acompanhamento": 12, "apresentou_sintomas": True},
        content_type="application/json",
    )
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.SUSPEITO


# ------------------------------------------- Contato cadastrado pela árvore


def test_contato_em_vigilancia_reagente_vai_para_monitoramento(unidade: UnidadeSaude) -> None:
    indice = nova(unidade, "Indice", Pessoa.StatusGeral.EM_TRATAMENTO)
    contato = nova(unidade, "Contato", Pessoa.StatusGeral.CONTATO)

    assert aplicar_resultado_teste_rapido(
        vincular(indice, contato, PossuiContato.ResultadoTesteRapido.REAGENTE)
    )
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.MONITORAMENTO


def test_contato_em_vigilancia_com_sintoma_volta_a_triagem(unidade: UnidadeSaude) -> None:
    contato = nova(unidade, "Contato", Pessoa.StatusGeral.CONTATO)
    monitoramento = MonitoramentoContato.objects.create(
        pessoa=contato, data_avaliacao=HOJE, mes_acompanhamento=3, apresentou_sintomas=True
    )

    assert converter_contato_com_sintomas(monitoramento)
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.SUSPEITO


def test_triagem_descartada_nao_tira_o_contato_da_vigilancia(unidade: UnidadeSaude) -> None:
    contato = nova(unidade, "Contato", Pessoa.StatusGeral.CONTATO)
    triagem = AtendimentoTriagem.objects.create(
        pessoa=contato, desfecho=AtendimentoTriagem.Desfecho.DESCARTADO
    )

    assert aplicar_desfecho_triagem(triagem) is False
    contato.refresh_from_db()
    assert contato.status_geral == Pessoa.StatusGeral.CONTATO


@pytest.fixture
def cliente_api(db: None) -> Client:
    User.objects.create_user("arvore", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="arvore", password="x")
    return cliente


def corpo_de_contato_novo(indice: Pessoa, unidade: UnidadeSaude) -> dict[str, object]:
    return {
        "paciente_indice": str(indice.pk),
        "grau_parentesco": "FILHO",
        "tipo_contato": "DOMICILIAR",
        "nome_completo": "Filho do Indice",
        "cpf": "52998224725",
        "data_nascimento": "2012-05-10",
        "sexo": "M",
        "unidade": str(unidade.pk),
        # O cliente tenta escolher a situação; a API deve ignorar.
        "status_geral": "EM_TRATAMENTO",
    }


def test_cadastro_de_contato_cria_pessoa_em_vigilancia_e_vinculo(
    unidade: UnidadeSaude, cliente_api: Client
) -> None:
    indice = nova(unidade, "Indice", Pessoa.StatusGeral.EM_TRATAMENTO)

    resposta = cliente_api.post(
        "/api/contatos/cadastrar/",
        corpo_de_contato_novo(indice, unidade),
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.content
    contato = Pessoa.objects.get(nome_completo="Filho do Indice")
    assert contato.status_geral == Pessoa.StatusGeral.CONTATO
    vinculo = PossuiContato.objects.get(paciente_indice=indice, contato=contato)
    assert vinculo.grau_parentesco == PossuiContato.GrauParentesco.FILHO
    assert resposta.json()["id_possui_contato"] == str(vinculo.pk)


def test_cadastro_de_contato_invalido_nao_grava_nada(
    unidade: UnidadeSaude, cliente_api: Client
) -> None:
    indice = nova(unidade, "Indice", Pessoa.StatusGeral.EM_TRATAMENTO)
    corpo = corpo_de_contato_novo(indice, unidade)
    corpo["nome_completo"] = ""

    resposta = cliente_api.post(
        "/api/contatos/cadastrar/", corpo, content_type="application/json"
    )

    assert resposta.status_code == 400
    assert "nome_completo" in resposta.json(), "erro plano, sob o campo da ficha"
    assert Pessoa.objects.count() == 1, "nenhuma pessoa solta foi criada"
    assert PossuiContato.objects.count() == 0


# ------------------------------------------------------ Reação x recidiva


def curar(pessoa: Pessoa, quando: date) -> ConfirmacaoDiagnostico:
    return ConfirmacaoDiagnostico.objects.create(
        pessoa=pessoa,
        data_notificacao=quando - timedelta(days=365),
        forma_clinica=ConfirmacaoDiagnostico.FormaClinica.DIMORFA,
        classificacao_operacional=ConfirmacaoDiagnostico.ClassificacaoOperacional.MB,
        esquema_terapeutico=ConfirmacaoDiagnostico.EsquemaTerapeutico.PQT_MB,
        modo_deteccao=ConfirmacaoDiagnostico.ModoDeteccao.ENCAMINHAMENTO,
        data_alta=quando,
        tipo_alta=ConfirmacaoDiagnostico.TipoAlta.CURA,
    )


def test_sem_alta_anterior_e_reacao(unidade: UnidadeSaude) -> None:
    """Reação durante o próprio tratamento não é recidiva."""
    paciente = nova(unidade, "Em Tratamento", Pessoa.StatusGeral.EM_TRATAMENTO)

    assert classificar_reacao(paciente, HOJE) == ReacaoHansenica.Classificacao.TRATAMENTO_REACAO


def test_dentro_de_cinco_anos_e_reacao(unidade: UnidadeSaude) -> None:
    paciente = nova(unidade, "Curada Ha 3 Anos", Pessoa.StatusGeral.POS_ALTA)
    curar(paciente, HOJE - timedelta(days=365 * 3))

    assert classificar_reacao(paciente, HOJE) == ReacaoHansenica.Classificacao.TRATAMENTO_REACAO


def test_depois_de_cinco_anos_e_recidiva(unidade: UnidadeSaude) -> None:
    """Passados 5 anos, a hipótese é doença nova — e ela exige SINAN próprio."""
    paciente = nova(unidade, "Curada Ha 7 Anos", Pessoa.StatusGeral.POS_ALTA)
    curar(paciente, HOJE - timedelta(days=365 * 7))

    assert classificar_reacao(paciente, HOJE) == ReacaoHansenica.Classificacao.RECIDIVA


def test_borda_exata_dos_cinco_anos(unidade: UnidadeSaude) -> None:
    """No dia do quinto aniversário da alta ainda é reação; no dia seguinte, recidiva."""
    paciente = nova(unidade, "Na Borda", Pessoa.StatusGeral.POS_ALTA)
    alta = date(2020, 6, 15)
    curar(paciente, alta)
    limite = alta.replace(year=alta.year + ANOS_ATE_RECIDIVA)

    assert classificar_reacao(paciente, limite) == ReacaoHansenica.Classificacao.TRATAMENTO_REACAO
    assert (
        classificar_reacao(paciente, limite + timedelta(days=1))
        == ReacaoHansenica.Classificacao.RECIDIVA
    )


def test_classificacao_e_gravada_pelo_save(unidade: UnidadeSaude) -> None:
    paciente = nova(unidade, "Reagiu Tarde", Pessoa.StatusGeral.POS_ALTA)
    curar(paciente, HOJE - timedelta(days=365 * 8))

    reacao = ReacaoHansenica.objects.create(
        pessoa=paciente,
        tipo_reacao=ReacaoHansenica.TipoReacao.TIPO_2,
        medicacao=ReacaoHansenica.Medicacao.TALIDOMIDA,
        data_inicio=HOJE,
        # Valor forjado: o save recalcula.
        classificacao=ReacaoHansenica.Classificacao.TRATAMENTO_REACAO,
    )

    reacao.refresh_from_db()
    assert reacao.classificacao == ReacaoHansenica.Classificacao.RECIDIVA


# ------------------------------------------------------ Controle quinquenal


def test_acompanhamento_marca_suspeita_de_falencia(unidade: UnidadeSaude) -> None:
    paciente = nova(unidade, "Pos Alta", Pessoa.StatusGeral.POS_ALTA)
    confirmacao = curar(paciente, HOJE - timedelta(days=400))

    acompanhamento = AcompanhamentoPosAlta.objects.create(
        confirmacao=confirmacao,
        ano_acompanhamento=1,
        resultado_baciloscopia=AcompanhamentoPosAlta.ResultadoBaciloscopia.POSITIVA,
        suspeita_falencia=True,
        conduta="Encaminhada para reavaliação médica.",
    )

    assert acompanhamento.suspeita_falencia is True
    assert confirmacao.acompanhamentos_pos_alta.count() == 1


def test_um_acompanhamento_por_ano(unidade: UnidadeSaude) -> None:
    from django.db import IntegrityError, transaction

    paciente = nova(unidade, "Pos Alta Unica", Pessoa.StatusGeral.POS_ALTA)
    confirmacao = curar(paciente, HOJE - timedelta(days=400))
    AcompanhamentoPosAlta.objects.create(confirmacao=confirmacao, ano_acompanhamento=2)

    with pytest.raises(IntegrityError), transaction.atomic():
        AcompanhamentoPosAlta.objects.create(confirmacao=confirmacao, ano_acompanhamento=2)
