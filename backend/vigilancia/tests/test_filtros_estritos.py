"""Testes do backend de filtros estritos.

O comportamento padrão do django-filter é ignorar parâmetro desconhecido e devolver
a lista inteira com HTTP 200. Num sistema clínico esse silêncio é o pior tipo de
falha: a resposta errada tem exatamente a aparência da certa.

Descoberto na Tarefa 4.4a, quando `?perda_pelos=true` devolveu todas as lesões
porque o filtro não estava declarado no ViewSet.
"""

from __future__ import annotations

from datetime import date

import pytest
from django.contrib.auth.models import User
from django.test import Client

from vigilancia.models import AvaliacaoClinica, Lesao, Pessoa, UnidadeSaude


@pytest.fixture
def cliente(db: None) -> Client:
    User.objects.create_user("consulta", password="x")
    c = Client(headers={"accept": "application/json"})
    assert c.login(username="consulta", password="x")
    return c


@pytest.fixture
def duas_lesoes(db: None) -> AvaliacaoClinica:
    """Uma lesão com perda de pelos e outra sem — o par que expõe o filtro frouxo."""
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    pessoa = Pessoa.objects.create(
        nome_completo="Paciente Teste",
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
    )
    avaliacao = AvaliacaoClinica.objects.create(pessoa=pessoa)
    Lesao.objects.create(
        avaliacao_clinica=avaliacao,
        coordenada_x=0.12,
        coordenada_y=0.47,
        regiao_anatomica="Antebraço direito",
        tipo_lesao=Lesao.TipoLesao.MACULA,
        perda_pelos=True,
        sensibilidade_termica=Lesao.Sensibilidade.AUSENTE,
    )
    Lesao.objects.create(
        avaliacao_clinica=avaliacao,
        coordenada_x=0.74,
        coordenada_y=0.28,
        regiao_anatomica="Dorso",
        tipo_lesao=Lesao.TipoLesao.PLACA,
        perda_pelos=False,
        sensibilidade_termica=Lesao.Sensibilidade.PRESERVADA,
    )
    return avaliacao


def test_filtro_desconhecido_e_recusado(cliente: Client, duas_lesoes: AvaliacaoClinica) -> None:
    """Nome errado vira 400, e não a lista inteira disfarçada de recorte."""
    resposta = cliente.get("/api/lesoes/?perda_de_pelos=true")  # nome inexistente

    assert resposta.status_code == 400
    corpo = resposta.json()
    assert corpo["filtros_desconhecidos"] == ["perda_de_pelos"]
    assert "perda_pelos" in corpo["filtros_aceitos"]


def test_filtro_booleano_realmente_filtra(
    cliente: Client, duas_lesoes: AvaliacaoClinica
) -> None:
    assert cliente.get("/api/lesoes/").json()["count"] == 2
    assert cliente.get("/api/lesoes/?perda_pelos=true").json()["count"] == 1
    assert cliente.get("/api/lesoes/?perda_pelos=false").json()["count"] == 1


def test_filtro_de_sensibilidade_realmente_filtra(
    cliente: Client, duas_lesoes: AvaliacaoClinica
) -> None:
    """A consulta epidemiológica que justificou a decisão D8."""
    resposta = cliente.get("/api/lesoes/?sensibilidade_termica=AUSENTE")

    assert resposta.status_code == 200
    assert resposta.json()["count"] == 1


@pytest.mark.parametrize("parametro", ["search=Dorso", "ordering=regiao_anatomica", "page=1"])
def test_parametros_que_nao_sao_filtro_continuam_aceitos(
    cliente: Client, duas_lesoes: AvaliacaoClinica, parametro: str
) -> None:
    """Busca, ordenação e paginação não podem ser confundidas com filtro."""
    assert cliente.get(f"/api/lesoes/?{parametro}").status_code == 200


def test_valor_invalido_em_filtro_conhecido_tambem_nao_passa_batido(
    cliente: Client, duas_lesoes: AvaliacaoClinica
) -> None:
    """Domínio fechado com valor fora da lista não pode devolver tudo."""
    resposta = cliente.get("/api/lesoes/?tipo_lesao=NAO_EXISTE")

    assert resposta.status_code == 400


def test_recorte_por_varias_situacoes(cliente: Client, duas_lesoes: AvaliacaoClinica) -> None:
    """`status_geral__in` é o recorte padrão de cada módulo — tem que filtrar de verdade."""
    unidade = UnidadeSaude.objects.get()
    for nome, status in [
        ("Contato", Pessoa.StatusGeral.CONTATO),
        ("Monitorado", Pessoa.StatusGeral.MONITORAMENTO),
    ]:
        Pessoa.objects.create(
            nome_completo=nome,
            data_nascimento=date(1990, 1, 1),
            sexo=Pessoa.Sexo.MASCULINO,
            unidade=unidade,
            status_geral=status,
        )

    assert cliente.get("/api/pessoas/").json()["count"] == 3
    resposta = cliente.get("/api/pessoas/?status_geral__in=CONTATO,MONITORAMENTO")
    assert resposta.status_code == 200
    assert {p["nome_completo"] for p in resposta.json()["results"]} == {"Contato", "Monitorado"}
    assert cliente.get("/api/pessoas/?status_geral__in=NAO_EXISTE").status_code == 400
