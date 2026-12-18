"""Testes do cálculo do Grau de Incapacidade Física (decisão D6).

O GIF é a variável que sai do prontuário para a notificação e para os indicadores do
serviço. Dois erros aqui são silenciosos e graves:

- **devolver 0 onde não houve avaliação** — um falso negativo que declara ausência de
  incapacidade sobre uma ficha em branco;
- **perder o pior lado** — um paciente com garra numa das mãos sairia como grau 0 se
  o cálculo olhasse só a outra.

Ambos têm teste próprio abaixo. As regras seguem a legenda oficial do formulário
(`.context/05-ANS.md`, seção 7), com o limiar de 2 g (violeta) nas mãos e nos pés.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

import pytest
from django.contrib.auth.models import User
from django.test import Client
from django.utils import timezone

from vigilancia.ans import (
    PONTOS_MAO,
    PONTOS_PE,
    GrausIncapacidade,
    calcular_gif,
    comparar_soma,
    ficha_em_branco,
)
from vigilancia.models import AvaliacaoNeurologica, Pessoa, UnidadeSaude


def calcular(ficha: dict[str, Any]) -> GrausIncapacidade:
    return calcular_gif(
        ficha["mapa_rosto_olhos"],
        ficha["mapa_forca_motora"],
        ficha["mapa_sensibilidade_monofilamentos"],
    )


def gif(ficha: dict[str, Any]) -> tuple[int | None, int | None, int | None, int | None]:
    r = calcular(ficha)
    return (r.olhos, r.maos, r.pes, r.maior)


def olho(ficha: dict[str, Any], lado: str = "direito") -> dict[str, Any]:
    resultado: dict[str, Any] = ficha["mapa_rosto_olhos"]["olhos"][lado]
    return resultado


def sens(ficha: dict[str, Any], segmento: str, lado: str) -> dict[str, Any]:
    resultado: dict[str, Any] = ficha["mapa_sensibilidade_monofilamentos"][segmento][lado]
    return resultado


# --------------------------------------------------------------- Não avaliado


def test_mapa_vazio_nao_e_grau_zero() -> None:
    """O erro mais perigoso: declarar "sem incapacidade" sobre ficha em branco."""
    r = calcular_gif({}, {}, {})
    assert (r.olhos, r.maos, r.pes, r.maior, r.soma) == (None, None, None, None, None)


def test_avaliacao_parcial_so_pontua_o_que_foi_avaliado() -> None:
    """Só os olhos foram examinados: mãos e pés continuam "não avaliados"."""
    ficha = ficha_em_branco()
    olho(ficha)["fenda_mm"] = 3

    r = calcular_gif(ficha["mapa_rosto_olhos"], {}, {})

    assert (r.olhos, r.maos, r.pes, r.maior) == (2, None, None, 2)


def test_malha_segue_o_desenho_oficial() -> None:
    """7 pontos por mão e 10 por pé, cada um com um ponto dorsal fora da palma/planta."""
    ficha = ficha_em_branco()
    for segmento, total in (("maos", 7), ("pes", 10)):
        for lado in ficha["mapa_sensibilidade_monofilamentos"][segmento].values():
            assert len(lado["pontos"]) == total
            assert all(cor is None for cor in lado["pontos"].values())
    assert sum(p.dorsal for p in PONTOS_MAO) == sum(p.dorsal for p in PONTOS_PE) == 1


def test_ficha_completa_normal_e_grau_zero() -> None:
    """Aqui o zero é legítimo: tudo foi avaliado e nada foi encontrado."""
    r = calcular(ficha_em_branco())
    assert (r.olhos, r.maos, r.pes, r.maior, r.soma) == (0, 0, 0, 0, 0)


# ---------------------------------------------------------------------- Olhos


@pytest.mark.parametrize("achado", ["ectropio", "triquiase", "opacidade_corneana", "lagoftalmo"])
def test_deformidade_ocular_visivel_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    olho(ficha, "esquerdo")[achado] = True

    assert gif(ficha)[0] == 2


@pytest.mark.parametrize("campo", ["fenda_mm", "fenda_sem_forca_mm"])
def test_fenda_ao_fechar_olhos_e_lagoftalmo_grau_2(campo: str) -> None:
    ficha = ficha_em_branco()
    olho(ficha)[campo] = 2

    assert gif(ficha)[0] == 2


@pytest.mark.parametrize("campo", ["fenda_mm", "fenda_sem_forca_mm"])
def test_fenda_zero_nao_e_lagoftalmo(campo: str) -> None:
    ficha = ficha_em_branco()
    olho(ficha)[campo] = 0

    assert gif(ficha)[0] == 0


@pytest.mark.parametrize(("acuidade", "grau"), [(0.05, 2), (0.1, 0), (1.0, 0)])
def test_acuidade_abaixo_de_0_1_e_grau_2(acuidade: float, grau: int) -> None:
    ficha = ficha_em_branco()
    olho(ficha)["acuidade_visual"] = acuidade

    assert gif(ficha)[0] == grau


@pytest.mark.parametrize(
    "achado", ["diminuicao_sensibilidade_cornea", "diminuicao_forca_palpebras"]
)
def test_alteracao_sem_deformidade_no_olho_e_grau_1(achado: str) -> None:
    ficha = ficha_em_branco()
    olho(ficha)[achado] = True

    assert gif(ficha)[0] == 1


def test_nariz_nao_entra_no_gif() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_rosto_olhos"]["nariz"]["direito"]["perfuracao_septo"] = True

    assert gif(ficha) == (0, 0, 0, 0)


# ----------------------------------------------------------------------- Mãos


@pytest.mark.parametrize("achado", ["mao_caida", "atrofia_muscular"])
def test_deficiencia_visivel_na_mao_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["direita"]["achados"][achado] = True

    assert gif(ficha)[1] == 2


@pytest.mark.parametrize("tipo", ["GARRA_MOVEL", "GARRA_RIGIDA", "REABSORCAO"])
def test_garra_e_reabsorcao_sao_grau_2_sempre(tipo: str) -> None:
    ficha = ficha_em_branco()
    sens(ficha, "maos", "esquerda")["anotacoes"].append({"tipo": tipo, "x": 0.5, "y": 0.5})

    assert gif(ficha)[1] == 2


@pytest.mark.parametrize("tipo", ["LESAO_TROFICA", "LESAO_TRAUMATICA"])
def test_lesao_sem_perda_dos_2g_nao_entra_no_grau(tipo: str) -> None:
    """A legenda: lesão só conta em área que não sente o 2 g."""
    ficha = ficha_em_branco()
    lado = sens(ficha, "maos", "direita")
    lado["pontos"]["polpa_polegar"] = "VIOLETA"
    lado["anotacoes"].append({"tipo": tipo, "x": 0.5, "y": 0.5})

    assert gif(ficha)[1] == 0


@pytest.mark.parametrize("tipo", ["LESAO_TROFICA", "LESAO_TRAUMATICA"])
def test_lesao_com_perda_dos_2g_e_grau_2(tipo: str) -> None:
    ficha = ficha_em_branco()
    lado = sens(ficha, "maos", "direita")
    lado["pontos"]["polpa_polegar"] = "VERMELHO"
    lado["anotacoes"].append({"tipo": tipo, "x": 0.5, "y": 0.5})

    assert gif(ficha)[1] == 2


def test_lesao_so_conta_com_perda_na_mesma_mao() -> None:
    """Perda de sensibilidade na mão esquerda não valida a lesão da direita."""
    ficha = ficha_em_branco()
    sens(ficha, "maos", "esquerda")["pontos"]["polpa_polegar"] = "PRETO"
    sens(ficha, "maos", "direita")["anotacoes"].append(
        {"tipo": "LESAO_TROFICA", "x": 0.5, "y": 0.5}
    )

    r = calcular(ficha)
    assert (r.mao_direita, r.mao_esquerda) == (0, 1)


@pytest.mark.parametrize("filamento", ["VERDE", "AZUL", "VIOLETA"])
def test_quem_sente_o_2g_tem_sensibilidade_preservada(filamento: str) -> None:
    ficha = ficha_em_branco()
    sens(ficha, "maos", "esquerda")["pontos"]["polpa_indicador"] = filamento

    assert gif(ficha)[1] == 0


@pytest.mark.parametrize("filamento", ["VERMELHO", "LARANJA", "ROSA", "PRETO"])
def test_nao_sentir_o_2g_na_mao_e_grau_1(filamento: str) -> None:
    ficha = ficha_em_branco()
    sens(ficha, "maos", "esquerda")["pontos"]["polpa_indicador"] = filamento

    assert gif(ficha)[1] == 1


def test_forca_reduzida_na_mao_e_grau_1() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["maos"]["direita"]["forca"]["abducao_quinto_dedo"] = 4

    assert gif(ficha)[1] == 1


def test_pior_mao_prevalece() -> None:
    """Garra numa das mãos não pode ser diluída pela outra estar normal."""
    ficha = ficha_em_branco()
    sens(ficha, "maos", "esquerda")["anotacoes"].append({"tipo": "GARRA_RIGIDA"})

    r = calcular(ficha)
    assert (r.mao_direita, r.mao_esquerda, r.maos) == (0, 2, 2)


# ------------------------------------------------------------------------ Pés


@pytest.mark.parametrize("achado", ["pe_caido", "atrofia_muscular"])
def test_deficiencia_visivel_no_pe_e_grau_2(achado: str) -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["esquerdo"]["achados"][achado] = True

    assert gif(ficha)[2] == 2


def test_violeta_no_pe_e_normal() -> None:
    """Mesmo limiar da mão: sentir o 2 g é sensibilidade plantar preservada."""
    ficha = ficha_em_branco()
    sens(ficha, "pes", "direito")["pontos"]["calcanhar"] = "VIOLETA"

    assert gif(ficha)[2] == 0


def test_nao_sentir_o_2g_no_pe_e_grau_1() -> None:
    ficha = ficha_em_branco()
    sens(ficha, "pes", "direito")["pontos"]["calcanhar"] = "VERMELHO"

    assert gif(ficha)[2] == 1


def test_forca_reduzida_no_pe_e_grau_1() -> None:
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["direito"]["forca"]["dorsiflexao_pe"] = 3

    assert gif(ficha)[2] == 1


# ----------------------------------------------------------- Maior e soma


def test_maior_e_o_pior_entre_os_segmentos() -> None:
    ficha = ficha_em_branco()
    olho(ficha)["diminuicao_forca_palpebras"] = True  # olhos 1
    sens(ficha, "maos", "direita")["anotacoes"].append({"tipo": "REABSORCAO"})  # mãos 2
    # pés permanecem normais (0)

    assert gif(ficha) == (1, 2, 0, 2)


def test_soma_e_a_soma_dos_seis_lados() -> None:
    ficha = ficha_em_branco()
    olho(ficha, "esquerdo")["diminuicao_sensibilidade_cornea"] = True  # b = 1
    sens(ficha, "maos", "direita")["anotacoes"].append({"tipo": "GARRA_MOVEL"})  # c = 2
    sens(ficha, "pes", "esquerdo")["pontos"]["halux"] = "ROSA"  # f = 1

    r = calcular(ficha)
    assert (r.olho_direito, r.olho_esquerdo) == (0, 1)
    assert (r.mao_direita, r.mao_esquerda) == (2, 0)
    assert (r.pe_direito, r.pe_esquerdo) == (0, 1)
    assert r.soma == 4


def test_soma_fica_em_branco_com_um_lado_nao_avaliado() -> None:
    """Soma parcial pareceria incapacidade menor do que a real."""
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["esquerdo"] = {}
    ficha["mapa_sensibilidade_monofilamentos"]["pes"]["esquerdo"] = {}

    r = calcular(ficha)
    assert r.pe_esquerdo is None
    assert r.maior == 0
    assert r.soma is None


# -------------------------------------------------------- Robustez do parser


@pytest.mark.parametrize(
    "lixo",
    [
        {"maos": "texto no lugar do dicionário"},
        {"maos": {"direita": None}},
        {"maos": {"direita": {"forca": {"abducao_polegar": "cinco"}}}},
        {"pes": {"direito": {"achados": {"pe_caido": "sim"}}}},
    ],
)
def test_mapa_malformado_nao_derruba_o_calculo(lixo: dict[str, Any]) -> None:
    """Formulário salvo pela metade não pode estourar erro 500 no atendimento."""
    resultado = calcular_gif({"olhos": "lixo"}, lixo, {"maos": {"direita": {"anotacoes": "x"}}})

    assert resultado.maior in (None, 0, 1, 2)


def test_achado_com_string_nao_conta_como_verdadeiro() -> None:
    """`"sim"` não é `True`: só o booleano marca o achado."""
    ficha = ficha_em_branco()
    ficha["mapa_forca_motora"]["pes"]["direito"]["achados"]["pe_caido"] = "sim"

    assert gif(ficha)[2] == 0


def test_booleano_nao_e_medida() -> None:
    """`True` é `int` em Python; como fenda, não pode virar "1 mm"."""
    ficha = ficha_em_branco()
    olho(ficha)["fenda_mm"] = True

    assert gif(ficha)[0] == 0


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
    sens(ficha, "maos", "direita")["anotacoes"].append({"tipo": "GARRA_MOVEL"})

    ans = AvaliacaoNeurologica.objects.create(pessoa=paciente, **ficha)

    ans.refresh_from_db()
    assert (ans.grau_incapacidade_olhos, ans.grau_incapacidade_maos) == (0, 2)
    assert (ans.grau_incapacidade_mao_direita, ans.grau_incapacidade_mao_esquerda) == (2, 0)
    assert ans.grau_incapacidade_maior == 2
    assert ans.soma_graus_incapacidade == 2


def test_gif_e_recalculado_quando_o_mapa_muda(paciente: Pessoa) -> None:
    ans = AvaliacaoNeurologica.objects.create(pessoa=paciente, **ficha_em_branco())
    assert ans.grau_incapacidade_maior == 0

    ans.mapa_rosto_olhos["olhos"]["direito"]["fenda_mm"] = 4
    ans.save()

    ans.refresh_from_db()
    assert ans.grau_incapacidade_maior == 2
    assert ans.grau_incapacidade_olho_direito == 2


def test_api_ignora_grau_enviado_pelo_cliente(paciente: Pessoa) -> None:
    """A tela não pode contrabandear um grau que os achados não sustentam."""
    medico = User.objects.create_user("medico", password="x")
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
            "grau_incapacidade_pe_direito": 0,
            "grau_incapacidade_maior": 0,
            "soma_graus_incapacidade": 0,
        },
        content_type="application/json",
    )

    assert resposta.status_code == 201, resposta.content
    corpo = resposta.json()
    assert corpo["grau_incapacidade_pes"] == 2
    assert corpo["grau_incapacidade_pe_direito"] == 2
    assert corpo["grau_incapacidade_maior"] == 2
    assert corpo["soma_graus_incapacidade"] == 2
    # A assinatura é de quem está logado.
    assert corpo["profissional_responsavel"] == medico.pk


# ---------------------------------------------------------- Evolução da soma


@pytest.mark.parametrize(
    ("atual", "anterior", "esperado"),
    [(3, 1, "PIOROU"), (1, 3, "MELHOROU"), (2, 2, "IGUAL"), (2, None, None), (None, 2, None)],
)
def test_comparar_soma(atual: int | None, anterior: int | None, esperado: str | None) -> None:
    """Sem as duas somas não há comparação: um lado a menos pareceria melhora."""
    assert comparar_soma(atual, anterior) == esperado


def test_api_informa_a_evolucao_em_relacao_a_ans_anterior(paciente: Pessoa) -> None:
    User.objects.create_user("medico", password="x")
    cliente = Client(headers={"accept": "application/json"})
    assert cliente.login(username="medico", password="x")

    primeira = ficha_em_branco()
    olho(primeira)["diminuicao_forca_palpebras"] = True  # soma 1
    AvaliacaoNeurologica.objects.create(
        pessoa=paciente,
        data_hora_avaliacao_neurologica=timezone.make_aware(datetime(2026, 1, 10, 9)),
        **primeira,
    )
    segunda = ficha_em_branco()
    olho(segunda)["diminuicao_forca_palpebras"] = True  # a = 1
    sens(segunda, "maos", "direita")["anotacoes"].append({"tipo": "GARRA_MOVEL"})  # c = 2
    AvaliacaoNeurologica.objects.create(
        pessoa=paciente,
        data_hora_avaliacao_neurologica=timezone.make_aware(datetime(2026, 4, 10, 9)),
        **segunda,
    )

    resposta = cliente.get(
        "/api/avaliacoes-neurologicas/",
        {"pessoa": str(paciente.pk), "ordering": "-data_hora_avaliacao_neurologica"},
    )

    assert resposta.status_code == 200, resposta.content
    recente, antiga = resposta.json()["results"]
    assert (recente["soma_graus_incapacidade"], recente["evolucao_soma"]) == (3, "PIOROU")
    assert (antiga["soma_graus_incapacidade"], antiga["evolucao_soma"]) == (1, None)
