"""Testes das fichas multidisciplinares.

A renda per capita é o número que a equipe usa para avaliar acesso a benefício. Se
fosse digitada, poderia contradizer a renda e o tamanho do domicílio que estão ao
lado dela na mesma ficha — e ninguém compararia os três na hora de decidir.
"""

from __future__ import annotations

from datetime import date
from typing import Any

import pytest
from django.contrib.auth.models import User
from django.test import Client

from vigilancia.models import AtendimentoMultidisciplinar, Pessoa, UnidadeSaude
from vigilancia.multidisciplinar import FICHAS, calcular_derivados, ficha_em_branco


@pytest.fixture
def paciente(db: None) -> Pessoa:
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    return Pessoa.objects.create(
        nome_completo="Paciente Social",
        data_nascimento=date(1988, 3, 3),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
    )


@pytest.mark.parametrize(
    ("renda", "pessoas", "esperado"),
    [
        (1500, 4, 375.0),
        ("1412.00", 1, 1412.0),
        (1000, 3, 333.33),  # arredondamento para centavos
        (0, 5, 0.0),
    ],
)
def test_renda_per_capita_e_calculada(renda: Any, pessoas: int, esperado: float) -> None:
    dados = calcular_derivados(
        "SERVICO_SOCIAL",
        {"renda_familiar_total": renda, "pessoas_no_domicilio": pessoas},
    )

    assert dados["renda_per_capita"] == esperado


@pytest.mark.parametrize(
    "dados",
    [
        {"renda_familiar_total": 1500},  # sem o número de pessoas
        {"pessoas_no_domicilio": 3},  # sem a renda
        {"renda_familiar_total": 1500, "pessoas_no_domicilio": 0},  # divisão por zero
        {"renda_familiar_total": "não sei", "pessoas_no_domicilio": 2},
        {},
    ],
)
def test_ficha_incompleta_nao_inventa_renda_per_capita(dados: dict[str, Any]) -> None:
    """Sem os dois dados não há conta possível: o campo fica nulo, não zero."""
    assert calcular_derivados("SERVICO_SOCIAL", dados)["renda_per_capita"] is None


def test_valor_digitado_e_sobrescrito_pelo_calculo() -> None:
    """A ficha não pode gravar um per capita que contradiz a própria renda."""
    dados = calcular_derivados(
        "SERVICO_SOCIAL",
        {
            "renda_familiar_total": 1200,
            "pessoas_no_domicilio": 4,
            "renda_per_capita": 9999,  # valor forjado
        },
    )

    assert dados["renda_per_capita"] == 300.0


def test_outras_especialidades_nao_ganham_campo_derivado() -> None:
    dados = calcular_derivados("FISIOTERAPIA", {"queixa_principal": "garra em D4"})

    assert "renda_per_capita" not in dados
    assert dados["queixa_principal"] == "garra em D4"


def test_dados_malformados_nao_derrubam_o_calculo() -> None:
    assert calcular_derivados("SERVICO_SOCIAL", "texto no lugar do objeto") == {}


@pytest.mark.parametrize("especialidade", sorted(FICHAS))
def test_ficha_em_branco_cobre_todos_os_campos(especialidade: str) -> None:
    branco = ficha_em_branco(especialidade)

    assert set(branco) == {campo["chave"] for campo in FICHAS[especialidade]}


def test_calculo_acontece_no_save_do_model(paciente: Pessoa) -> None:
    atendimento = AtendimentoMultidisciplinar.objects.create(
        pessoa=paciente,
        especialidade=AtendimentoMultidisciplinar.Especialidade.SERVICO_SOCIAL,
        dados_atendimento={"renda_familiar_total": 2000, "pessoas_no_domicilio": 5},
    )

    atendimento.refresh_from_db()
    assert atendimento.dados_atendimento["renda_per_capita"] == 400.0


def test_prontuario_unificado_reune_as_especialidades(paciente: Pessoa) -> None:
    """A verificação da Tarefa 4.5: tudo no prontuário do mesmo paciente."""
    User.objects.create_user("social", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="social", password="x")

    for especialidade in ("SERVICO_SOCIAL", "FISIOTERAPIA", "PSICOLOGIA"):
        resposta = cliente.post(
            "/api/atendimentos-multidisciplinares/",
            {
                "pessoa": str(paciente.pk),
                "especialidade": especialidade,
                "dados_atendimento": ficha_em_branco(especialidade),
                "evolucao": f"Atendimento de {especialidade}",
            },
            content_type="application/json",
        )
        assert resposta.status_code == 201, resposta.content
        # A ficha carrega a assinatura de quem preencheu.
        assert resposta.json()["profissional_nome"] == "social"

    do_paciente = cliente.get(f"/api/atendimentos-multidisciplinares/?pessoa={paciente.pk}").json()
    assert do_paciente["count"] == 3
    assert {a["especialidade"] for a in do_paciente["results"]} == {
        "SERVICO_SOCIAL",
        "FISIOTERAPIA",
        "PSICOLOGIA",
    }
    assert {a["pessoa"] for a in do_paciente["results"]} == {str(paciente.pk)}


def test_estrutura_das_fichas_e_publicada(paciente: Pessoa) -> None:
    User.objects.create_user("fisio", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="fisio", password="x")

    corpo = cliente.get("/api/multidisciplinar/estrutura/").json()

    assert set(corpo["fichas"]) == {
        "SERVICO_SOCIAL",
        "FISIOTERAPIA",
        "PSICOLOGIA",
        "AVALIACAO_MEDICA",
        "TECNICO_ENFERMAGEM",
    }
    assert {c["chave"] for c in corpo["fichas"]["TECNICO_ENFERMAGEM"]} == {
        "pressao_sistolica",
        "pressao_diastolica",
        "peso",
        "glicemia_capilar",
    }
    chaves_sociais = {c["chave"] for c in corpo["fichas"]["SERVICO_SOCIAL"]}
    # Os quatro dados que a Tarefa 4.5 nomeia explicitamente.
    assert {"nis", "cadastro_unico", "bolsa_familia", "renda_per_capita"} <= chaves_sociais
