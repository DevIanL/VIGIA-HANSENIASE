"""Testes dos recortes da lista de pessoas.

Três filtros derivam de regra clínica e por isso são testados nas bordas: a idade
(que o bloqueio da farmácia também usa), a ficha SINAN que define a situação (que
não pode ser a de uma cura antiga num paciente em recidiva) e o alerta de retorno
da PQT (que tem de ser a mesma cor do dashboard).
"""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.filtros import subtrair_anos
from vigilancia.models import (
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    Pessoa,
    PossuiContato,
    UnidadeSaude,
)
from vigilancia.tasks import SITUACAO_VERMELHO, levantar_alertas_pqt

Ficha = ConfirmacaoDiagnostico


@pytest.fixture
def cliente(db: None) -> Client:
    User.objects.create_user("consulta", password="x")
    c = Client(headers={"accept": "application/json"})
    assert c.login(username="consulta", password="x")
    return c


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def criar_pessoa(unidade: UnidadeSaude, nome: str, nascimento: date = date(1990, 1, 1)) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=nascimento,
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
    )


def criar_ficha(
    pessoa: Pessoa,
    forma: str,
    *,
    notificacao: date,
    alta: date | None = None,
) -> ConfirmacaoDiagnostico:
    return Ficha.objects.create(
        pessoa=pessoa,
        data_notificacao=notificacao,
        forma_clinica=forma,
        classificacao_operacional=Ficha.ClassificacaoOperacional.MB,
        esquema_terapeutico=Ficha.EsquemaTerapeutico.PQT_MB,
        modo_deteccao=Ficha.ModoDeteccao.ENCAMINHAMENTO,
        data_alta=alta,
        tipo_alta=Ficha.TipoAlta.CURA if alta else "",
    )


def nomes(cliente: Client, consulta: str) -> set[str]:
    resposta = cliente.get(f"/api/pessoas/?{consulta}")
    assert resposta.status_code == 200, resposta.json()
    return {p["nome_completo"] for p in resposta.json()["results"]}


@pytest.mark.parametrize(
    ("hoje", "anos", "esperado"),
    [
        (date(2026, 9, 25), 30, date(1996, 9, 25)),
        (date(2024, 2, 29), 1, date(2023, 2, 28)),  # destino não bissexto
        (date(2024, 2, 29), 4, date(2020, 2, 29)),
    ],
)
def test_subtrair_anos(hoje: date, anos: int, esperado: date) -> None:
    assert subtrair_anos(hoje, anos) == esperado


def test_faixa_etaria_respeita_o_aniversario(cliente: Client, unidade: UnidadeSaude) -> None:
    """Quem faz 30 hoje já tem 30; quem faz 30 amanhã ainda tem 29."""
    hoje = timezone.localdate()
    fez_hoje = criar_pessoa(unidade, "Fez 30 hoje", subtrair_anos(hoje, 30))
    faz_amanha = criar_pessoa(
        unidade, "Faz 30 amanhã", subtrair_anos(hoje, 30) + timedelta(days=1)
    )
    assert (fez_hoje.idade, faz_amanha.idade) == (30, 29)

    assert nomes(cliente, "idade_min=30") == {"Fez 30 hoje"}
    assert nomes(cliente, "idade_max=29") == {"Faz 30 amanhã"}
    assert nomes(cliente, "idade_min=29&idade_max=30") == {"Fez 30 hoje", "Faz 30 amanhã"}


@pytest.mark.parametrize("valor", ["-1", "25.5", "abc"])
def test_idade_invalida_e_recusada(cliente: Client, unidade: UnidadeSaude, valor: str) -> None:
    assert cliente.get(f"/api/pessoas/?idade_min={valor}").status_code == 400


def test_filtro_clinico_olha_a_ficha_que_define_a_situacao(
    cliente: Client, unidade: UnidadeSaude
) -> None:
    """Recidiva: a cura antiga (tuberculoide) não pode responder pela ficha aberta."""
    pessoa = criar_pessoa(unidade, "Recidiva")
    criar_ficha(
        pessoa, Ficha.FormaClinica.TUBERCULOIDE,
        notificacao=date(2010, 1, 10), alta=date(2011, 1, 10),
    )
    criar_ficha(pessoa, Ficha.FormaClinica.VIRCHOWIANA, notificacao=date(2026, 8, 1))
    criar_pessoa(unidade, "Sem ficha")

    assert nomes(cliente, "forma_clinica__in=VIRCHOWIANA") == {"Recidiva"}
    assert nomes(cliente, "forma_clinica__in=TUBERCULOIDE") == set()
    assert nomes(cliente, "forma_clinica__in=TUBERCULOIDE,VIRCHOWIANA") == {"Recidiva"}
    assert nomes(cliente, "notificacao_de=2026-01-01&notificacao_ate=2026-12-31") == {
        "Recidiva"
    }
    assert nomes(cliente, "notificacao_ate=2020-01-01") == set()


def test_alerta_pqt_e_a_mesma_cor_do_dashboard(cliente: Client, unidade: UnidadeSaude) -> None:
    hoje = timezone.localdate()
    faltou = criar_pessoa(unidade, "Faltou")
    criar_ficha(faltou, Ficha.FormaClinica.DIMORFA, notificacao=hoje - timedelta(days=40))
    em_dia = criar_pessoa(unidade, "Em dia")
    criar_ficha(em_dia, Ficha.FormaClinica.DIMORFA, notificacao=hoje)

    vermelhos = {
        a["paciente"] for a in levantar_alertas_pqt() if a["situacao"] == SITUACAO_VERMELHO
    }
    assert nomes(cliente, "alerta_pqt__in=VERMELHO") == vermelhos == {"Faltou"}
    assert nomes(cliente, "alerta_pqt__in=EM_DIA,VERMELHO") == {"Faltou", "Em dia"}


@pytest.mark.parametrize(
    "consulta",
    [
        "sexo__in=X",
        "cor__in=AZUL",
        "forma_clinica__in=NAO_EXISTE",
        "alerta_pqt__in=ROXO",
        "unidade__in=nao-e-uuid",
        "idade=30",  # parâmetro que não existe
    ],
)
def test_valor_ou_parametro_invalido_da_400(
    cliente: Client, unidade: UnidadeSaude, consulta: str
) -> None:
    assert cliente.get(f"/api/pessoas/?{consulta}").status_code == 400


def test_territorio_por_texto_parcial(cliente: Client, unidade: UnidadeSaude) -> None:
    pessoa = criar_pessoa(unidade, "Da Cidade Nova")
    pessoa.bairro = "Cidade Nova"
    pessoa.acs_referencia = "Maria das Dores"
    pessoa.save()
    criar_pessoa(unidade, "Sem bairro")

    assert nomes(cliente, "bairro=cidade") == {"Da Cidade Nova"}
    assert nomes(cliente, "acs_referencia=dores") == {"Da Cidade Nova"}
    assert nomes(cliente, f"unidade__in={unidade.pk}") == {"Da Cidade Nova", "Sem bairro"}


def test_filtro_da_fila_da_recepcao(cliente: Client, unidade: UnidadeSaude) -> None:
    """Desfecho e origem aceitam várias escolhas; a lista vem só com o recorte pedido."""
    desfechos = AtendimentoTriagem.Desfecho
    origens = AtendimentoTriagem.OrigemEncaminhamento
    for nome, desfecho, origem in [
        ("Descartada UBS", desfechos.DESCARTADO, origens.UBS),
        ("Consulta UBS", desfechos.ENCAMINHADO_CONSULTA, origens.UBS),
        ("Consulta espontânea", desfechos.ENCAMINHADO_CONSULTA, origens.DEMANDA_ESPONTANEA),
    ]:
        AtendimentoTriagem.objects.create(
            pessoa=criar_pessoa(unidade, nome), desfecho=desfecho, origem_encaminhamento=origem
        )

    def nomes_triagem(consulta: str) -> set[str]:
        resposta = cliente.get(f"/api/triagens/?{consulta}")
        assert resposta.status_code == 200, resposta.json()
        return {t["pessoa_nome"] for t in resposta.json()["results"]}

    assert nomes_triagem("desfecho__in=DESCARTADO") == {"Descartada UBS"}
    assert nomes_triagem("origem_encaminhamento__in=UBS,DEMANDA_ESPONTANEA") == {
        "Descartada UBS", "Consulta UBS", "Consulta espontânea",
    }
    assert nomes_triagem("desfecho__in=ENCAMINHADO_CONSULTA&origem_encaminhamento__in=UBS") == {
        "Consulta UBS"
    }
    assert nomes_triagem("ordering=-pessoa__nome_completo")
    assert cliente.get("/api/triagens/?desfecho__in=NAO_EXISTE").status_code == 400


def test_filtro_da_arvore_de_contatos(cliente: Client, unidade: UnidadeSaude) -> None:
    """"Sem teste" acha o campo em branco — é a lista da busca ativa."""
    indice = criar_pessoa(unidade, "Índice")
    resultados = PossuiContato.ResultadoTesteRapido
    for nome, tipo, resultado in [
        ("Reagente", PossuiContato.TipoContato.DOMICILIAR, resultados.REAGENTE),
        ("Sem teste casa", PossuiContato.TipoContato.DOMICILIAR, ""),
        ("Sem teste social", PossuiContato.TipoContato.SOCIAL, ""),
    ]:
        PossuiContato.objects.create(
            paciente_indice=indice,
            contato=criar_pessoa(unidade, nome),
            grau_parentesco=PossuiContato.GrauParentesco.FILHO,
            tipo_contato=tipo,
            data_teste_rapido=date(2026, 9, 1) if resultado else None,
            resultado_teste_rapido=resultado,
        )

    def nomes_contato(consulta: str) -> set[str]:
        resposta = cliente.get(f"/api/contatos/?{consulta}")
        assert resposta.status_code == 200, resposta.json()
        return {v["contato_nome"] for v in resposta.json()["results"]}

    assert nomes_contato("resultado_teste_rapido__in=SEM_REGISTRO&tipo_contato__in=DOMICILIAR") == {
        "Sem teste casa"
    }
    assert nomes_contato("resultado_teste_rapido__in=REAGENTE,SEM_REGISTRO") == {
        "Reagente", "Sem teste casa", "Sem teste social",
    }
    assert nomes_contato("teste_de=2026-08-01&teste_ate=2026-09-30") == {"Reagente"}
    assert nomes_contato("contato__status_geral__in=SUSPEITO&ordering=-contato__nome_completo")
    assert cliente.get("/api/contatos/?resultado_teste_rapido__in=XYZ").status_code == 400
