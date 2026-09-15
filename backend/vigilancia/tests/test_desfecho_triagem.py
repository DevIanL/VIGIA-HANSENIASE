"""Testes da regra do desfecho da triagem (decisão D6).

A regra do minimundo é enganosamente simples: "Descartado encerra a jornada
clínica, mantém relatórios". O erro fácil aqui é **apagar** o descartado — o que
destruiria a estatística de produtividade do serviço — ou, pior, rebaixar para
"descartado" um paciente que já está em PQT, tirando-o do motor de alertas e
mandando-o direto para o abandono silencioso.
"""

from __future__ import annotations

from datetime import date

import pytest
from django.contrib.auth.models import User
from django.test import Client

from vigilancia.models import AtendimentoTriagem, Pessoa, UnidadeSaude
from vigilancia.regras import aplicar_desfecho_triagem


@pytest.fixture
def unidade(db: None) -> UnidadeSaude:
    return UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")


def nova_pessoa(
    unidade: UnidadeSaude,
    nome: str = "Pessoa Teste",
    status: str = Pessoa.StatusGeral.SUSPEITO,
) -> Pessoa:
    return Pessoa.objects.create(
        nome_completo=nome,
        data_nascimento=date(1990, 1, 1),
        sexo=Pessoa.Sexo.FEMININO,
        unidade=unidade,
        status_geral=status,
    )


def test_descartado_muda_status_mas_mantem_o_registro(unidade: UnidadeSaude) -> None:
    """O caso descartado sai da lista de ativos sem sumir do banco."""
    pessoa = nova_pessoa(unidade)
    triagem = AtendimentoTriagem.objects.create(
        pessoa=pessoa,
        desfecho=AtendimentoTriagem.Desfecho.DESCARTADO,
        observacoes_iniciais="Mancha compatível com micose",
    )

    assert aplicar_desfecho_triagem(triagem) is True

    pessoa.refresh_from_db()
    assert pessoa.status_geral == Pessoa.StatusGeral.DESCARTADO
    # A triagem continua no banco, alimentando a produtividade do serviço.
    assert AtendimentoTriagem.objects.filter(pk=triagem.pk).exists()
    assert Pessoa.objects.filter(pk=pessoa.pk).exists()


def test_descartado_some_da_lista_de_ativos(unidade: UnidadeSaude) -> None:
    """Descartado não aparece entre suspeitos nem entre pacientes em tratamento."""
    pessoa = nova_pessoa(unidade, "Foi Descartada")
    aplicar_desfecho_triagem(
        AtendimentoTriagem.objects.create(
            pessoa=pessoa, desfecho=AtendimentoTriagem.Desfecho.DESCARTADO
        )
    )

    ativos = Pessoa.objects.exclude(status_geral=Pessoa.StatusGeral.DESCARTADO)
    assert pessoa not in ativos
    assert Pessoa.objects.filter(status_geral=Pessoa.StatusGeral.DESCARTADO).count() == 1


def test_encaminhado_para_consulta_mantem_suspeito(unidade: UnidadeSaude) -> None:
    pessoa = nova_pessoa(unidade)
    triagem = AtendimentoTriagem.objects.create(
        pessoa=pessoa, desfecho=AtendimentoTriagem.Desfecho.ENCAMINHADO_CONSULTA
    )

    assert aplicar_desfecho_triagem(triagem) is False
    pessoa.refresh_from_db()
    assert pessoa.status_geral == Pessoa.StatusGeral.SUSPEITO


def test_descartado_pode_ser_revertido(unidade: UnidadeSaude) -> None:
    """Recepção corrigiu o desfecho: a pessoa volta a ser suspeita."""
    pessoa = nova_pessoa(unidade, status=Pessoa.StatusGeral.DESCARTADO)
    triagem = AtendimentoTriagem.objects.create(
        pessoa=pessoa, desfecho=AtendimentoTriagem.Desfecho.ENCAMINHADO_CONSULTA
    )

    assert aplicar_desfecho_triagem(triagem) is True
    pessoa.refresh_from_db()
    assert pessoa.status_geral == Pessoa.StatusGeral.SUSPEITO


@pytest.mark.parametrize(
    "status_protegido",
    [
        Pessoa.StatusGeral.EM_TRATAMENTO,
        Pessoa.StatusGeral.MONITORAMENTO,
        Pessoa.StatusGeral.POS_ALTA,
    ],
)
def test_triagem_nao_retrocede_quem_ja_avancou(
    unidade: UnidadeSaude, status_protegido: str
) -> None:
    """Uma queixa descartada não pode tirar da PQT quem já está em tratamento.

    É a falha mais perigosa desta regra: o paciente sairia do motor de alertas e
    ninguém perceberia que ele parou de voltar.
    """
    pessoa = nova_pessoa(unidade, status=status_protegido)
    triagem = AtendimentoTriagem.objects.create(
        pessoa=pessoa, desfecho=AtendimentoTriagem.Desfecho.DESCARTADO
    )

    assert aplicar_desfecho_triagem(triagem) is False
    pessoa.refresh_from_db()
    assert pessoa.status_geral == status_protegido


def test_regra_vale_tambem_pela_api(unidade: UnidadeSaude) -> None:
    """A transição não pode depender de quem chamou: pela API tem que valer igual."""
    User.objects.create_user("recepcao", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="recepcao", password="x")

    pessoa = nova_pessoa(unidade, "Entrou Pela API")
    resposta = cliente.post(
        "/api/triagens/",
        {"pessoa": str(pessoa.pk), "desfecho": "DESCARTADO"},
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.content
    pessoa.refresh_from_db()
    assert pessoa.status_geral == Pessoa.StatusGeral.DESCARTADO
    assert AtendimentoTriagem.objects.count() == 1
