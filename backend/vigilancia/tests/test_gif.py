"""Testes do cálculo do Grau de Incapacidade Física (decisão D6).

O GIF é a variável que sai do prontuário para a notificação e para os indicadores do
serviço. Dois erros aqui são silenciosos e graves:

- **devolver 0 onde não houve avaliação** — um falso negativo que declara ausência de
  incapacidade sobre uma ficha em branco;
- **perder o pior lado** — um paciente com garra numa das mãos sairia como grau 0 se
  o cálculo olhasse só a outra.

Ambos têm teste próprio abaixo.
"""

from __future__ import annotations

from datetime import date
from typing import Any

import pytest
from django.contrib.auth.models import User
from django.test import Client

from vigilancia.ans import calcular_gif, ficha_em_branco
from vigilancia.models import AvaliacaoNeurologica, Pessoa, UnidadeSaude


def mapas(**alteracoes: Any) -> dict[str, Any]:
    """Ficha normal, com as alterações pedidas aplicadas por cima."""
    base = ficha_em_branco()
    base.update(alteracoes)
    return base


def gif(fichas: dict[str, Any]) -> tuple[int | None, int | None, int | None, int | None]:
    r = calcular_gif(
        fichas["mapa_rosto_olhos"],
        fichas["mapa_forca_motora"],
        fichas["mapa_sensibilidade_monofilamentos"],
    )
    return (r.olhos, r.maos, r.pes, r.maior)


# --------------------------------------------------------------- Não avaliado


def test_mapa_vazio_nao_e_grau_zero() -> None:
    """O erro mais perigoso: declarar "sem incapacidade" sobre ficha em branco."""
    assert calcular_gif({}, {}, {}) == (None, None, None, None)


def test_avaliacao_parcial_so_pontua_o_que_foi_avaliado() -> None:
    """Só os olhos foram examinados: mãos e pés continuam "não avaliados"."""
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["direito"]["lagoftalmo"] = True

    olhos, maos, pes, maior = calcular_gif(ficha["mapa_rosto_olhos"], {}, {})

    assert (olhos, maos, pes) == (2, None, None)
    assert maior == 2


def test_ficha_completa_normal_e_grau_zero() -> None:
    """Aqui o zero é legítimo: tudo foi avaliado e nada foi encontrado."""
    assert gif(ficha_em_branco()) == (0, 0, 0, 0)


# ---------------------------------------------------------------------- Olhos


@pytest.mark.parametrize(
    "achado",
    ["lagoftalmo", "ectropio", "triquiase", "opacidade_corneana_central"],
)
def test_deformidade_ocular_visivel_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["esquerdo"][achado] = True

    assert gif(ficha)[0] == 2


@pytest.mark.parametrize("acuidade", ["MENOR_0_1", "NAO_CONTA_DEDOS"])
def test_acuidade_reduzida_e_grau_2(acuidade: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["direito"]["acuidade_visual"] = acuidade

    assert gif(ficha)[0] == 2


def test_forca_palpebral_reduzida_sem_deformidade_e_grau_1() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["direito"]["forca_palpebral"] = 3

    assert gif(ficha)[0] == 1


# ----------------------------------------------------------------------- Mãos


@pytest.mark.parametrize(
    "achado", ["garra", "reabsorcao", "mao_caida", "lesao_trofica", "lesao_traumatica"]
)
def test_achado_de_inspecao_na_mao_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["direita"]["achados"][achado] = True

    assert gif(ficha)[1] == 2


def test_sensibilidade_palmar_diminuida_e_grau_1() -> None:
    """Na mão, sentir apenas o azul já indica diminuição."""
    ficha = ficha_em_branco()
    ficha["mapa_sensibilidade_monofilamentos"]["maos"]["esquerda"]["p4"] = "AZUL"

    assert gif(ficha)[1] == 1


def test_forca_reduzida_na_mao_e_grau_1() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["direita"]["forca"]["abdutor_minimo"] = 3

    assert gif(ficha)[1] == 1


def test_pior_mao_prevalece() -> None:
    """Garra numa das mãos não pode ser diluída pela outra estar normal."""
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["esquerda"]["achados"]["garra"] = True

    assert gif(ficha)[1] == 2


# ------------------------------------------------------------------------ Pés


@pytest.mark.parametrize(
    "achado",
    ["garra", "reabsorcao", "pe_caido", "contratura_tornozelo", "lesao_trofica"],
)
def test_achado_de_inspecao_no_pe_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["esquerdo"]["achados"][achado] = True

    assert gif(ficha)[2] == 2


def test_azul_no_pe_ainda_e_normal() -> None:
    """O pé exige mais pressão que a mão: o limiar normal vai até o azul."""
    ficha = ficha_em_branco()
    ficha["mapa_sensibilidade_monofilamentos"]["pes"]["direito"]["p3"] = "AZUL"

    assert gif(ficha)[2] == 0


@pytest.mark.parametrize("filamento", ["VIOLETA", "VERMELHO", "LARANJA", "ROSA", "PRETO"])
def test_filamento_acima_do_limiar_do_pe_e_grau_1(filamento: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_sensibilidade_monofilamentos"]["pes"]["direito"]["p3"] = filamento

    assert gif(ficha)[2] == 1


# ----------------------------------------------------------------- Grau maior


def test_maior_e_o_pior_entre_os_segmentos() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["direito"]["forca_palpebral"] = 4  # olhos 1
    ficha["mapa_forca_motora"]["maos"]["direita"]["achados"]["garra"] = True  # mãos 2
    # pés permanecem normais (0)

    assert gif(ficha) == (1, 2, 0, 2)


# -------------------------------------------------------- Robustez do parser


@pytest.mark.parametrize(
    "lixo",
    [
        {"maos": "texto no lugar do dicionário"},
        {"maos": {"direita": None}},
        {"maos": {"direita": {"forca": {"abdutor_minimo": "cinco"}}}},
        {"pes": {"direito": {"achados": {"garra": "sim"}}}},
    ],
)
def test_mapa_malformado_nao_derruba_o_calculo(lixo: dict[str, Any]) -> None:
    """Formulário salvo pela metade não pode estourar erro 500 no atendimento."""
    resultado = calcular_gif({}, lixo, {})

    assert resultado.maior in (None, 0, 1, 2)


def test_achado_com_string_nao_conta_como_verdadeiro() -> None:
    """`"sim"` não é `True`: só o booleano marca o achado."""
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["direito"]["achados"]["garra"] = "sim"

    assert gif(ficha)[2] == 0


# ------------------------------------------------------- Persistência e API


@pytest.fixture
def paciente(db: None) -> Pessoa:
    unidade = UnidadeSaude.objects.create(nome_unidade="CMPDS", bairro="Centro")
    return Pessoa.objects.create(
        nome_completo="Paciente ANS",
        data_nascimento=date(1985, 6, 1),
        sexo=Pessoa.Sexo.MASCULINO,
        unidade=unidade,
    )


def test_gif_e_gravado_pelo_save_do_model(paciente: Pessoa) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["direita"]["achados"]["garra"] = True

    ans = AvaliacaoNeurologica.objects.create(pessoa=paciente, **ficha)

    ans.refresh_from_db()
    assert (ans.grau_incapacidade_olhos, ans.grau_incapacidade_maos) == (0, 2)
    assert ans.grau_incapacidade_maior == 2


def test_gif_e_recalculado_quando_o_mapa_muda(paciente: Pessoa) -> None:
    ans = AvaliacaoNeurologica.objects.create(pessoa=paciente, **ficha_em_branco())
    assert ans.grau_incapacidade_maior == 0

    ans.mapa_rosto_olhos["direito"]["lagoftalmo"] = True
    ans.save()

    ans.refresh_from_db()
    assert ans.grau_incapacidade_maior == 2


def test_api_ignora_grau_enviado_pelo_cliente(paciente: Pessoa) -> None:
    """A tela não pode contrabandear um grau que os achados não sustentam."""
    User.objects.create_user("medico", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="medico", password="x")

    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["direito"]["achados"]["pe_caido"] = True

    resposta = cliente.post(
        "/api/avaliacoes-neurologicas/",
        {
            "pessoa": str(paciente.pk),
            **ficha,
            # Tentativa de forçar "sem incapacidade" contra os achados:
            "grau_incapacidade_pes": 0,
            "grau_incapacidade_maior": 0,
        },
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.content
    corpo = resposta.json()
    assert corpo["grau_incapacidade_pes"] == 2
    assert corpo["grau_incapacidade_maior"] == 2
