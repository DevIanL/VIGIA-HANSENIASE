"""Simulação coerente do ambulatório, para desenvolvimento e demonstração.

`zerar` apaga os dados clínicos; `popular` recria uma coorte fictícia em que cada pessoa
tem exatamente os registros que a situação dela exige, conforme
`.context/04-DADOS-POR-ETAPA.md`; `verificar_consistencia` confere essa matriz em
qualquer banco — inclusive depois de cadastros feitos à mão pela tela.

**A situação das pessoas nunca é gravada direto.** A simulação registra triagens, fichas,
doses e testes e chama as mesmas regras de `regras.py` que a API chama. O GIF sai do
`save()` da ANS, a renda per capita do `save()` multidisciplinar, a classificação da
reação do `save()` de `ReacaoHansenica`. Se uma regra mudar, a simulação muda junto em
vez de contradizê-la.

Todas as datas são relativas a "hoje": rodar o comando de novo daqui a um mês continua
produzindo um paciente em dia, um amarelo e um vermelho no dashboard.
"""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any, Final, TypeVar

from django.contrib.auth.models import User
from django.db import models
from django.utils import timezone

from vigilancia import ans, multidisciplinar
from vigilancia.models import (
    AcompanhamentoPosAlta,
    AtendimentoMultidisciplinar,
    AtendimentoTriagem,
    AvaliacaoClinica,
    AvaliacaoNeurologica,
    ConfirmacaoDiagnostico,
    DispensacaoReacao,
    InvestigacaoLaboratorial,
    Lesao,
    MonitoramentoContato,
    Pessoa,
    PossuiContato,
    ReacaoHansenica,
    RegistroDose,
    UnidadeSaude,
    ValidacaoPlanejamentoFamiliar,
)
from vigilancia.regras import (
    aplicar_desfecho_triagem,
    aplicar_resultado_teste_rapido,
    aplicar_situacao_do_tratamento,
    confirmacao_que_define_a_situacao,
    converter_contato_com_sintomas,
    situacao_do_tratamento,
)
from vigilancia.tasks import DOSES_PREVISTAS, INTERVALO_DOSE_DIAS
from vigilancia.validadores import digitos_verificadores_cpf

M = TypeVar("M", bound=models.Model)

Status = Pessoa.StatusGeral
Sexo = Pessoa.Sexo
Forma = ConfirmacaoDiagnostico.FormaClinica
Classificacao = ConfirmacaoDiagnostico.ClassificacaoOperacional
Esquema = ConfirmacaoDiagnostico.EsquemaTerapeutico
Alta = ConfirmacaoDiagnostico.TipoAlta
Parentesco = PossuiContato.GrauParentesco
Teste = PossuiContato.ResultadoTesteRapido
Momento = AvaliacaoNeurologica.MomentoAvaliacao
Exame = InvestigacaoLaboratorial.TipoExame
Especialidade = AtendimentoMultidisciplinar.Especialidade
Medicacao = ReacaoHansenica.Medicacao
TipoReacao = ReacaoHansenica.TipoReacao
Origem = AtendimentoTriagem.OrigemEncaminhamento

#: Ordem de exclusão: quem aponta com PROTECT sai antes de quem é apontado.
ORDEM_DE_EXCLUSAO: Final[tuple[type[models.Model], ...]] = (
    AcompanhamentoPosAlta,
    RegistroDose,
    DispensacaoReacao,
    ReacaoHansenica,
    ValidacaoPlanejamentoFamiliar,
    AtendimentoMultidisciplinar,
    MonitoramentoContato,
    PossuiContato,
    InvestigacaoLaboratorial,
    AvaliacaoNeurologica,
    Lesao,
    AvaliacaoClinica,
    AtendimentoTriagem,
    ConfirmacaoDiagnostico,
    Pessoa,
    UnidadeSaude,
)

# --------------------------------------------------------------------------
# Território fictício
# --------------------------------------------------------------------------

MUNICIPIO: Final = "Fortaleza"
UNIDADES: Final = (
    ("UBS Vila Esperança", "Vila Esperança", "Francisca Holanda"),
    ("UBS Jardim das Flores", "Jardim das Flores", "Joana Silveira"),
    ("UBS Parque Santa Luzia", "Parque Santa Luzia", "Valdir Cavalcante"),
    ("UBS Conjunto Nova Vida", "Nova Vida", "Rosângela Pinheiro"),
)
RUAS: Final = (
    "Rua das Acácias",
    "Rua Padre Cícero",
    "Travessa São José",
    "Avenida Central",
    "Rua Boa Esperança",
    "Rua Treze de Maio",
)
NOMES_DE_MAE: Final = ("Maria", "Francisca", "Antônia", "Raimunda", "Ana", "Josefa")
CORES: Final = (
    Pessoa.Cor.PARDA,
    Pessoa.Cor.BRANCA,
    Pessoa.Cor.PARDA,
    Pessoa.Cor.PRETA,
    Pessoa.Cor.PARDA,
    Pessoa.Cor.INDIGENA,
)
ESCOLARIDADES: Final = (
    Pessoa.Escolaridade.FUND_COMPLETO,
    Pessoa.Escolaridade.MEDIO_COMPLETO,
    Pessoa.Escolaridade.FUND_1_4_INCOMPLETO,
    Pessoa.Escolaridade.MEDIO_INCOMPLETO,
    Pessoa.Escolaridade.SUPERIOR_COMPLETO,
    Pessoa.Escolaridade.ANALFABETO,
)

#: Ficha social de cada paciente, em rodízio: renda total, pessoas na casa, CadÚnico,
#: Bolsa Família, moradia e insegurança alimentar.
PERFIS_SOCIAIS: Final = (
    ("1412.00", 4, True, True, "ALUGADA", True),
    ("2800.00", 3, False, False, "PROPRIA", False),
    ("950.00", 5, True, True, "CEDIDA", True),
    ("1900.00", 2, True, False, "PROPRIA", False),
    ("3500.00", 4, False, False, "ALUGADA", False),
)

#: Cartela entregue em cada esquema.
CARTELA: Final[dict[str, str]] = {
    Esquema.PQT_PB: "PQT-PB adulto",
    Esquema.PQT_MB: "PQT-MB adulto",
    Esquema.PQT_U: "PQT-U adulto",
}

#: Conduta registrada no vínculo conforme o teste rápido do contato.
CONDUTA_POR_TESTE: Final[dict[str, str]] = {
    Teste.REAGENTE: PossuiContato.DesfechoConduta.VIGILANCIA_ATIVA,
    Teste.NAO_REAGENTE: PossuiContato.DesfechoConduta.VACINACAO_BCG,
    Teste.INCONCLUSIVO: PossuiContato.DesfechoConduta.VIGILANCIA_ATIVA,
}

#: Índice baciloscópico de diagnóstico: positivo só no multibacilar.
INDICE_BACILOSCOPICO: Final[dict[str, float]] = {
    Forma.DIMORFA: 2.5,
    Forma.VIRCHOWIANA: 4.5,
}

# --------------------------------------------------------------------------
# Body map
# --------------------------------------------------------------------------

#: Centro de regiões do body map em coordenadas normalizadas. Frente na metade
#: esquerda da tela, costas na direita — ver `frontend/src/componentes/BodyMap.tsx`.
REGIOES: Final[tuple[tuple[str, float, float], ...]] = (
    ("Braço direito", 0.145, 0.298),
    ("Dorso", 0.74, 0.279),
    ("Coxa direita", 0.21, 0.642),
    ("Antebraço esquerdo", 0.385, 0.456),
    ("Região lombar", 0.74, 0.414),
    ("Face", 0.26, 0.093),
    ("Perna esquerda", 0.31, 0.819),
    ("Glúteos", 0.74, 0.512),
    ("Tórax", 0.26, 0.279),
    ("Braço esquerdo (posterior)", 0.625, 0.298),
    ("Abdome", 0.26, 0.414),
    ("Perna direita (posterior)", 0.79, 0.819),
)

L = Lesao
#: Aparência típica da lesão em cada forma clínica: tipo, cor, sensibilidades térmica,
#: dolorosa e tátil, perda de pelos, descrição e quantas lesões marcar.
PERFIL_DE_LESAO: Final[dict[str, tuple[str, str, str, str, str, bool, str, int]]] = {
    Forma.INDETERMINADA: (
        L.TipoLesao.MACULA,
        L.Cor.HIPOCROMICA,
        L.Sensibilidade.DIMINUIDA,
        L.Sensibilidade.PRESERVADA,
        L.Sensibilidade.PRESERVADA,
        False,
        "Mancha hipocrômica de bordas imprecisas.",
        1,
    ),
    Forma.TUBERCULOIDE: (
        L.TipoLesao.PLACA,
        L.Cor.ERITEMATOSA,
        L.Sensibilidade.AUSENTE,
        L.Sensibilidade.AUSENTE,
        L.Sensibilidade.DIMINUIDA,
        True,
        "Placa eritematosa de bordas nítidas, anidrótica.",
        2,
    ),
    Forma.DIMORFA: (
        L.TipoLesao.PLACA,
        L.Cor.ERITEMATO_ACASTANHADA,
        L.Sensibilidade.DIMINUIDA,
        L.Sensibilidade.DIMINUIDA,
        L.Sensibilidade.DIMINUIDA,
        True,
        "Placa eritemato-acastanhada, borda interna nítida e externa difusa.",
        4,
    ),
    Forma.VIRCHOWIANA: (
        L.TipoLesao.NODULO,
        L.Cor.ACASTANHADA,
        L.Sensibilidade.DIMINUIDA,
        L.Sensibilidade.PRESERVADA,
        L.Sensibilidade.PRESERVADA,
        True,
        "Nódulos sobre infiltração difusa da pele.",
        5,
    ),
}


def mapas_ans(grau: int) -> dict[str, Any]:
    """Mapas da ANS cujos achados levam ao grau pedido.

    O grau não é gravado: os achados são montados para que `ans.calcular_gif` chegue
    a ele, e o `save()` da ANS o calcula como faria com a ficha vinda da tela.
    """
    ficha = ans.ficha_em_branco()
    sensibilidade = ficha["mapa_sensibilidade_monofilamentos"]
    # Exame completo: todo ponto testado. Sente o verde, salvo onde o grau pede perda.
    for segmento in sensibilidade.values():
        for lado in segmento.values():
            lado["pontos"] = dict.fromkeys(lado["pontos"], "VERDE")
    ficha["mapa_rosto_olhos"]["olhos"]["direito"]["acuidade_visual"] = 1.0
    ficha["mapa_rosto_olhos"]["olhos"]["esquerdo"]["acuidade_visual"] = 1.0
    ficha["mapa_rosto_olhos"]["olhos"]["direito"]["fenda_mm"] = 0
    ficha["mapa_rosto_olhos"]["olhos"]["esquerdo"]["fenda_mm"] = 0
    if grau >= 1:
        # Vermelho (4 g): não sente o violeta — sensibilidade plantar alterada.
        for lado in ("direito", "esquerdo"):
            for ponto in ("halux", "cabeca_1_metatarso", "calcanhar"):
                sensibilidade["pes"][lado]["pontos"][ponto] = "VERMELHO"
            nervo = ficha["mapa_palpacao_nervos"]["membros_inferiores"]["tibial"][lado]
            nervo["espessado"] = True
        ficha["mapa_forca_motora"]["pes"]["queixas"] = "Dormência na planta dos pés."
    if grau >= 2:
        mao = ficha["mapa_forca_motora"]["maos"]["direita"]
        mao["forca"]["abducao_quinto_dedo"] = 3
        sensibilidade["maos"]["direita"]["anotacoes"].append(
            {"tipo": "GARRA_MOVEL", "x": 0.2, "y": 0.3}
        )
        ficha["mapa_palpacao_nervos"]["membros_superiores"]["ulnar"]["direito"].update(
            espessado=True, dor=True
        )
    return ficha


def cpf_ficticio(n: int) -> str:
    """CPF com dígito verificador válido, distinto para cada `n` da sequência."""
    base = f"{100_000_000 + n * 7_331:09d}"
    return base + digitos_verificadores_cpf(base)


def zerar() -> dict[str, int]:
    """Apaga todos os dados clínicos. Usuários, sessões e migrações ficam intactos."""
    apagados: dict[str, int] = {}
    for modelo in ORDEM_DE_EXCLUSAO:
        total, _ = modelo._default_manager.all().delete()
        apagados[modelo.__name__] = total
    return apagados


# --------------------------------------------------------------------------
# Construtores
# --------------------------------------------------------------------------


class Simulacao:
    """Grava registros coerentes entre si, passando pelas regras clínicas do sistema."""

    def __init__(self, hoje: date, profissional: User | None) -> None:
        self.hoje = hoje
        self.profissional = profissional
        self.unidades: list[UnidadeSaude] = []
        self._sequencia = 0

    # --- utilitários ------------------------------------------------------

    def _proximo(self) -> int:
        self._sequencia += 1
        return self._sequencia

    def dia(self, dias_atras: int) -> date:
        return self.hoje - timedelta(days=dias_atras)

    @staticmethod
    def instante(dia: date, hora: int = 8) -> datetime:
        return timezone.make_aware(datetime.combine(dia, time(hora, 0)))

    @staticmethod
    def gravar(objeto: M) -> M:
        """Valida como um formulário validaria — cartão SUS, telefone, constraints."""
        objeto.full_clean()
        objeto.save()
        return objeto

    def _nao_futuro(self, dia: date, o_que: str) -> None:
        if dia > self.hoje:
            raise ValueError(f"{o_que} cairia no futuro ({dia:%d/%m/%Y}).")

    # --- cadastro ---------------------------------------------------------

    def criar_unidades(self) -> None:
        self.unidades = [
            self.gravar(UnidadeSaude(nome_unidade=nome, bairro=bairro))
            for nome, bairro, _ in UNIDADES
        ]

    def _nascimento(self, idade: int, n: int) -> date:
        # Aniversário entre 2 semanas e 11 meses atrás: a idade calculada é exatamente
        # a pedida, seja qual for o dia em que o comando rodar.
        aniversario = self.hoje - timedelta(days=15 + (n * 37) % 320)
        return date(aniversario.year - idade, aniversario.month, min(aniversario.day, 28))

    def pessoa(
        self,
        nome: str,
        sexo: str,
        idade: int,
        unidade: int,
        *,
        estado_civil: str | None = None,
        gestante: bool = False,
        trimestre: int | None = None,
    ) -> Pessoa:
        """Paciente que chega pela porta: documentos completos e UBS de referência."""
        n = self._proximo()
        ubs = self.unidades[unidade]
        return self.gravar(
            Pessoa(
                nome_completo=nome,
                data_nascimento=self._nascimento(idade, n),
                sexo=sexo,
                cartao_sus=f"{700_000_000_000_000 + n * 7_919:015d}",
                cpf=cpf_ficticio(n),
                rg=f"{2_000_000 + n * 313}",
                telefone=f"859{88_000_000 + n * 1_231:08d}",
                nome_mae=f"{NOMES_DE_MAE[n % len(NOMES_DE_MAE)]} {nome.split()[-1]}",
                estado_civil=estado_civil or self._estado_civil(idade),
                cor=CORES[n % len(CORES)],
                escolaridade=ESCOLARIDADES[n % len(ESCOLARIDADES)],
                endereco=f"{RUAS[n % len(RUAS)]}, {100 + n * 7}",
                bairro=ubs.bairro,
                municipio=MUNICIPIO,
                unidade=ubs,
                acs_referencia=UNIDADES[unidade][2],
                gestante=gestante,
                trimestre_gestacao=trimestre,
            )
        )

    @staticmethod
    def _estado_civil(idade: int) -> str:
        return Pessoa.EstadoCivil.VIUVO if idade >= 65 else Pessoa.EstadoCivil.SOLTEIRO

    def contato(
        self,
        confirmacao: ConfirmacaoDiagnostico,
        nome: str,
        sexo: str,
        idade: int,
        parentesco: str,
        teste: str = "",
    ) -> PossuiContato:
        """Contato mapeado na notificação do caso índice, como faz a Vigilância.

        Nasce `CONTATO`, com o endereço, a UBS e o ACS da casa do paciente índice. O teste
        rápido, quando feito, é de uma semana depois da notificação.
        """
        indice = confirmacao.pessoa
        n = self._proximo()
        adulto = idade >= 18
        pessoa = self.gravar(
            Pessoa(
                nome_completo=nome,
                data_nascimento=self._nascimento(idade, n),
                sexo=sexo,
                cartao_sus=f"{700_000_000_000_000 + n * 7_919:015d}" if adulto else None,
                cpf=cpf_ficticio(n),
                telefone=indice.telefone,
                estado_civil=(
                    indice.estado_civil
                    if parentesco == Parentesco.CONJUGE
                    else self._estado_civil(idade)
                ),
                cor=indice.cor,
                escolaridade=(
                    ESCOLARIDADES[n % len(ESCOLARIDADES)]
                    if adulto
                    else Pessoa.Escolaridade.FUND_5_8_INCOMPLETO
                ),
                endereco=indice.endereco,
                bairro=indice.bairro,
                municipio=indice.municipio,
                unidade=indice.unidade,
                acs_referencia=indice.acs_referencia,
                status_geral=Status.CONTATO,
            )
        )
        data_teste = confirmacao.data_notificacao + timedelta(days=7) if teste else None
        if data_teste is not None:
            self._nao_futuro(data_teste, f"Teste rápido de {nome}")
        conduta = CONDUTA_POR_TESTE.get(teste, "")
        vinculo = self.gravar(
            PossuiContato(
                paciente_indice=indice,
                contato=pessoa,
                grau_parentesco=parentesco,
                tipo_contato=PossuiContato.TipoContato.DOMICILIAR,
                data_teste_rapido=data_teste,
                resultado_teste_rapido=teste,
                desfecho_conduta=conduta,
            )
        )
        aplicar_resultado_teste_rapido(vinculo)
        return vinculo

    def monitorar(
        self, vinculo: PossuiContato, mes: int, *, sintomas: bool = False
    ) -> MonitoramentoContato:
        """Retorno de monitoramento do contato `mes` meses depois do teste rápido."""
        assert vinculo.data_teste_rapido is not None
        dia = vinculo.data_teste_rapido + timedelta(days=30 * mes)
        self._nao_futuro(dia, f"Monitoramento de {mes} meses")
        monitoramento = self.gravar(
            MonitoramentoContato(
                pessoa=vinculo.contato,
                data_avaliacao=dia,
                mes_acompanhamento=mes,
                apresentou_sintomas=sintomas,
                conduta=(
                    "Mancha hipocrômica com alteração de sensibilidade; encaminhado à triagem."
                    if sintomas
                    else "Sem lesões de pele nem queixa neural. Mantida a vigilância."
                ),
            )
        )
        if sintomas:
            vinculo.desfecho_conduta = PossuiContato.DesfechoConduta.ENCAMINHADO_TRIAGEM
            self.gravar(vinculo)
        converter_contato_com_sintomas(monitoramento)
        return monitoramento

    # --- porta e consulta -------------------------------------------------

    def triagem(
        self,
        pessoa: Pessoa,
        dia: date,
        queixa: str,
        *,
        origem: str = Origem.UBS,
        descartar: bool = False,
    ) -> AtendimentoTriagem:
        triagem = self.gravar(
            AtendimentoTriagem(
                pessoa=pessoa,
                data_hora_atendimento=self.instante(dia, 7),
                origem_encaminhamento=origem,
                desfecho=(
                    AtendimentoTriagem.Desfecho.DESCARTADO
                    if descartar
                    else AtendimentoTriagem.Desfecho.ENCAMINHADO_CONSULTA
                ),
                observacoes_iniciais=queixa,
            )
        )
        aplicar_desfecho_triagem(triagem)
        return triagem

    def avaliacao_clinica(
        self,
        pessoa: Pessoa,
        dia: date,
        forma: str,
        historia: str,
        meses: int,
        foco: str = "Sem contato conhecido com hanseníase.",
    ) -> AvaliacaoClinica:
        """Consulta médica com as lesões típicas da forma clínica marcadas no body map."""
        tipo, cor, termica, dolorosa, tatil, pelos, descricao, quantas = PERFIL_DE_LESAO[forma]
        avaliacao = self.gravar(
            AvaliacaoClinica(
                pessoa=pessoa,
                data_hora_avaliacao_clinica=self.instante(dia, 9),
                motivo_investigacao_clinica="Lesão de pele com alteração de sensibilidade",
                tempo_doenca_meses=meses,
                historia_resumida=historia,
                foco_suspeito=foco,
            )
        )
        inicio = self._proximo() % len(REGIOES)
        for i in range(quantas):
            regiao, x, y = REGIOES[(inicio + i) % len(REGIOES)]
            self.gravar(
                Lesao(
                    avaliacao_clinica=avaliacao,
                    coordenada_x=x,
                    coordenada_y=y,
                    regiao_anatomica=regiao,
                    tipo_lesao=tipo,
                    descricao_especifica=descricao,
                    cor_lesao=cor,
                    prurido=False,
                    perda_pelos=pelos,
                    sensibilidade_termica=termica,
                    sensibilidade_dolorosa=dolorosa,
                    sensibilidade_tatil=tatil,
                )
            )
        return avaliacao

    def exame(
        self,
        pessoa: Pessoa,
        tipo: str,
        solicitado: date,
        *,
        concluido: date | None = None,
        resultado: str = "",
        laudo: dict[str, Any] | None = None,
    ) -> InvestigacaoLaboratorial:
        situacao = InvestigacaoLaboratorial.Status
        return self.gravar(
            InvestigacaoLaboratorial(
                pessoa=pessoa,
                tipo_exame=tipo,
                status=situacao.CONCLUIDO if concluido else situacao.SOLICITADO,
                data_solicitacao=solicitado,
                data_resultado=concluido,
                resultado_conclusao=resultado,
                dados_laudo=laudo or {},
            )
        )

    def ans(self, pessoa: Pessoa, dia: date, momento: str, grau: int) -> AvaliacaoNeurologica:
        avaliacao = self.gravar(
            AvaliacaoNeurologica(
                pessoa=pessoa,
                data_hora_avaliacao_neurologica=self.instante(dia, 10),
                momento_avaliacao=momento,
                profissional_responsavel=self.profissional,
                **mapas_ans(grau),
            )
        )
        if avaliacao.grau_incapacidade_maior != grau:
            raise ValueError(
                f"ANS de {pessoa.nome_completo}: achados deram GIF "
                f"{avaliacao.grau_incapacidade_maior}, esperado {grau}."
            )
        return avaliacao

    def atendimento(
        self, pessoa: Pessoa, especialidade: str, dia: date, dados: dict[str, Any], evolucao: str
    ) -> AtendimentoMultidisciplinar:
        return self.gravar(
            AtendimentoMultidisciplinar(
                pessoa=pessoa,
                especialidade=especialidade,
                data_atendimento=dia,
                dados_atendimento={**multidisciplinar.ficha_em_branco(especialidade), **dados},
                evolucao=evolucao,
                profissional_responsavel=self.profissional,
            )
        )

    def servico_social(self, pessoa: Pessoa, dia: date) -> AtendimentoMultidisciplinar:
        renda, moradores, cadunico, bolsa, moradia, fome = PERFIS_SOCIAIS[
            self._proximo() % len(PERFIS_SOCIAIS)
        ]
        return self.atendimento(
            pessoa,
            Especialidade.SERVICO_SOCIAL,
            dia,
            {
                "nis": f"{12_000_000_000 + self._sequencia * 4_517}" if cadunico else "",
                "cadastro_unico": cadunico,
                "bolsa_familia": bolsa,
                "renda_familiar_total": renda,
                "pessoas_no_domicilio": moradores,
                "situacao_moradia": moradia,
                "inseguranca_alimentar": fome,
            },
            "Orientado sobre direitos, benefícios e a importância de não interromper a PQT.",
        )

    def fisioterapia(self, pessoa: Pessoa, dia: date, grau: int) -> AtendimentoMultidisciplinar:
        return self.atendimento(
            pessoa,
            Especialidade.FISIOTERAPIA,
            dia,
            {
                "queixa_principal": (
                    "Mão direita em garra e dormência nos pés."
                    if grau >= 2
                    else "Dormência na planta dos pés."
                ),
                "reabilitacao_maos": grau >= 2,
                "reabilitacao_pes": True,
                "autocuidado_orientado": True,
                "exercicios_prescritos": True,
                "frequencia_semanal": 2,
                "palmilha": True,
                "calcado_adaptado": grau >= 2,
                "orteses": grau >= 2,
            },
            "Prevenção de incapacidades: autocuidado diário com os pés e exercícios.",
        )

    def psicologia(self, pessoa: Pessoa, dia: date, queixa: str) -> AtendimentoMultidisciplinar:
        return self.atendimento(
            pessoa,
            Especialidade.PSICOLOGIA,
            dia,
            {
                "queixa_principal": queixa,
                "sofrimento_por_estigma": True,
                "apoio_familiar": True,
                "acompanhamento_continuado": True,
            },
            "Acolhimento; retorno quinzenal.",
        )

    # --- diagnóstico e tratamento ----------------------------------------

    def diagnosticar(
        self,
        pessoa: Pessoa,
        notificacao: date,
        *,
        forma: str,
        esquema: str,
        grau: int,
        queixa: str,
        meses: int,
        recidiva: bool = False,
    ) -> ConfirmacaoDiagnostico:
        """Jornada da porta até a ficha SINAN, com tudo o que a matriz exige antes de tratar.

        Triagem três semanas antes, consulta com body map, ANS inicial e baciloscopia na
        semana seguinte, notificação com a primeira dose e o Serviço Social no mesmo dia.
        """
        self._nao_futuro(notificacao, f"Notificação de {pessoa.nome_completo}")
        multibacilar = forma in INDICE_BACILOSCOPICO
        consulta = notificacao - timedelta(days=14)

        self.triagem(
            pessoa,
            notificacao - timedelta(days=21),
            queixa,
            origem=Origem.DEMANDA_ESPONTANEA if recidiva else Origem.UBS,
        )
        self.avaliacao_clinica(pessoa, consulta, forma, queixa, meses)
        self.ans(pessoa, consulta, Momento.INICIAL, grau)
        indice = INDICE_BACILOSCOPICO.get(forma, 0.0)
        self.exame(
            pessoa,
            Exame.BACILOSCOPIA,
            consulta,
            concluido=notificacao - timedelta(days=7),
            resultado=(
                InvestigacaoLaboratorial.ResultadoConclusao.POSITIVO
                if multibacilar
                else InvestigacaoLaboratorial.ResultadoConclusao.NEGATIVO
            ),
            laudo={"indice_baciloscopico": indice},
        )

        n = self._proximo()
        confirmacao = ConfirmacaoDiagnostico(
            pessoa=pessoa,
            numero_sinan=f"{notificacao.year}{n:06d}",
            data_notificacao=notificacao,
            forma_clinica=forma,
            classificacao_operacional=Classificacao.MB if multibacilar else Classificacao.PB,
            esquema_terapeutico=esquema,
            classificacao_epidemiologica=(
                ConfirmacaoDiagnostico.ClassificacaoEpidemiologica.RECIDIVA
                if recidiva
                else ConfirmacaoDiagnostico.ClassificacaoEpidemiologica.CASO_NOVO
            ),
            modo_deteccao=(
                ConfirmacaoDiagnostico.ModoDeteccao.DEMANDA_ESPONTANEA
                if recidiva
                else ConfirmacaoDiagnostico.ModoDeteccao.ENCAMINHAMENTO
            ),
        )
        confirmacao.criado_em = self.instante(notificacao, 11)
        self.gravar(confirmacao)
        aplicar_situacao_do_tratamento(pessoa)

        self.servico_social(pessoa, notificacao)
        return confirmacao

    def doses(self, confirmacao: ConfirmacaoDiagnostico, quantidade: int) -> None:
        """Doses 1 a `quantidade`, a primeira na notificação e as demais a cada 28 dias."""
        for numero in range(1, quantidade + 1):
            dia = confirmacao.data_notificacao + timedelta(
                days=INTERVALO_DOSE_DIAS * (numero - 1)
            )
            self._nao_futuro(dia, f"Dose {numero} de {confirmacao.pessoa.nome_completo}")
            self.gravar(
                RegistroDose(
                    confirmacao=confirmacao,
                    numero_dose=numero,
                    data_visita=dia,
                    peso_atual=Decimal("68.50") + Decimal(numero) / 10,
                    tipo_cartela=CARTELA[confirmacao.esquema_terapeutico],
                    dose_supervisionada_tomada=True,
                    doses_domiciliares_entregues=27,
                    conduta_medica="Dose supervisionada tomada; cartela domiciliar entregue.",
                )
            )

    def ultima_dose(self, confirmacao: ConfirmacaoDiagnostico) -> date:
        ultima = confirmacao.doses.order_by("-numero_dose").first()
        return ultima.data_visita if ultima else confirmacao.data_notificacao

    def encerrar(self, confirmacao: ConfirmacaoDiagnostico, dia: date, tipo: str) -> None:
        self._nao_futuro(dia, f"Alta de {confirmacao.pessoa.nome_completo}")
        if dia < self.ultima_dose(confirmacao):
            raise ValueError(f"Alta de {confirmacao.pessoa.nome_completo} antes da última dose.")
        confirmacao.data_alta = dia
        confirmacao.tipo_alta = tipo
        self.gravar(confirmacao)
        aplicar_situacao_do_tratamento(confirmacao.pessoa)

    def curar(self, confirmacao: ConfirmacaoDiagnostico, grau: int) -> date:
        """Alta por cura um dia depois da última dose, com a ANS de alta."""
        alta = self.ultima_dose(confirmacao) + timedelta(days=1)
        self.ans(confirmacao.pessoa, alta, Momento.ALTA, grau)
        self.encerrar(confirmacao, alta, Alta.CURA)
        return alta

    def pos_alta(
        self, confirmacao: ConfirmacaoDiagnostico, ano: int, *, positiva: bool = False
    ) -> AcompanhamentoPosAlta:
        assert confirmacao.data_alta is not None
        dia = confirmacao.data_alta + timedelta(days=365 * ano + 5)
        self._nao_futuro(dia, f"Pós-alta ano {ano}")
        resultado = AcompanhamentoPosAlta.ResultadoBaciloscopia
        return self.gravar(
            AcompanhamentoPosAlta(
                confirmacao=confirmacao,
                ano_acompanhamento=ano,
                data_avaliacao=dia,
                resultado_baciloscopia=resultado.POSITIVA if positiva else resultado.NEGATIVA,
                suspeita_falencia=positiva,
                conduta=(
                    "Baciloscopia positiva: suspeita de falência terapêutica, "
                    "encaminhado para investigação de resistência."
                    if positiva
                    else "Sem sinais de atividade da doença."
                ),
            )
        )

    def reacao(
        self,
        confirmacao: ConfirmacaoDiagnostico,
        tipo: str,
        inicio: date,
        medicacao: str,
    ) -> ReacaoHansenica:
        return self.gravar(
            ReacaoHansenica(
                pessoa=confirmacao.pessoa,
                confirmacao=confirmacao,
                tipo_reacao=tipo,
                data_inicio=inicio,
                medicacao=medicacao,
                conduta=(
                    "Talidomida 100 mg/dia; exige validação mensal da enfermagem."
                    if medicacao == Medicacao.TALIDOMIDA
                    else "Prednisona 1 mg/kg/dia com redução gradual."
                ),
            )
        )

    def validacoes_mensais(self, pessoa: Pessoa, desde: date, *, mes_corrente: bool) -> None:
        """Validação de planejamento familiar de cada mês desde `desde`.

        Sem `mes_corrente`, o mês de hoje fica sem validação — a farmácia bloqueia.
        """
        mes = desde.replace(day=1)
        atual = self.hoje.replace(day=1)
        while mes < atual or (mes_corrente and mes == atual):
            dia = min(self.hoje, mes + timedelta(days=2))
            self.gravar(
                ValidacaoPlanejamentoFamiliar(
                    pessoa=pessoa,
                    mes_referencia=mes,
                    data_beta_hcg=dia,
                    resultado_beta_hcg=ValidacaoPlanejamentoFamiliar.ResultadoBetaHcg.NEGATIVO,
                    data_anticoncepcional=dia,
                    metodo_anticoncepcional="Injetável mensal",
                    profissional_responsavel=self.profissional,
                )
            )
            mes = (mes + timedelta(days=32)).replace(day=1)


# --------------------------------------------------------------------------
# Coorte
# --------------------------------------------------------------------------


def popular(hoje: date, profissional: User | None = None) -> None:
    """Grava a coorte fictícia inteira. Chamar dentro de uma transação."""
    s = Simulacao(hoje, profissional)
    s.criar_unidades()
    _em_tratamento(s)
    _encerrados(s)
    _recepcao(s)


def _notificacao(s: Simulacao, dias_desde_ultima_dose: int, doses: int) -> date:
    """Data de notificação para que a última de `doses` caia `dias_desde...` atrás."""
    return s.dia(dias_desde_ultima_dose + INTERVALO_DOSE_DIAS * (doses - 1))


def _em_tratamento(s: Simulacao) -> None:
    casado = Pessoa.EstadoCivil.CASADO

    # PQT em dia: PB, terceira dose há 10 dias.
    joao = s.pessoa("João Pereira dos Santos", Sexo.MASCULINO, 45, 0, estado_civil=casado)
    ficha = s.diagnosticar(
        joao, _notificacao(s, 10, 3), forma=Forma.TUBERCULOIDE, esquema=Esquema.PQT_PB,
        grau=0, queixa="Mancha avermelhada no braço há 8 meses, sem coceira.", meses=8,
    )
    s.doses(ficha, 3)
    s.contato(ficha, "Rita de Cássia Santos", Sexo.FEMININO, 42, Parentesco.CONJUGE,
              Teste.NAO_REAGENTE)
    s.contato(ficha, "Lucas Pereira Santos", Sexo.MASCULINO, 14, Parentesco.FILHO)

    # Amarelo: MB, 24 dias desde a quinta dose. Irmão reagente em monitoramento.
    antonio = s.pessoa("Antônio Carlos Ribeiro", Sexo.MASCULINO, 52, 1)
    ficha = s.diagnosticar(
        antonio, _notificacao(s, 24, 5), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB,
        grau=1, queixa="Várias manchas no corpo e dormência nos pés.", meses=14,
    )
    s.doses(ficha, 5)
    s.fisioterapia(antonio, ficha.data_notificacao + timedelta(days=28), 1)
    irmao = s.contato(ficha, "Paulo Roberto Ribeiro", Sexo.MASCULINO, 49, Parentesco.IRMAO,
                      Teste.REAGENTE)
    s.monitorar(irmao, 3)

    # Vermelho: MB, 40 dias sem voltar. A esposa reagente apresentou sintoma.
    francisco = s.pessoa("Francisco das Chagas Lima", Sexo.MASCULINO, 38, 2,
                         estado_civil=casado)
    ficha = s.diagnosticar(
        francisco, _notificacao(s, 40, 4), forma=Forma.VIRCHOWIANA, esquema=Esquema.PQT_MB,
        grau=2, queixa="Caroços na pele, nariz entupido e mão direita fraca.", meses=24,
    )
    s.doses(ficha, 4)
    s.fisioterapia(francisco, ficha.data_notificacao + timedelta(days=28), 2)
    esposa = s.contato(ficha, "Antônia Maria Lima", Sexo.FEMININO, 36, Parentesco.CONJUGE,
                       Teste.REAGENTE)
    sintoma = s.monitorar(esposa, 3, sintomas=True)
    antonia = esposa.contato
    chegada = sintoma.data_avaliacao + timedelta(days=2)
    s.triagem(antonia, chegada,
              "Contato de caso índice; mancha clara na coxa vista no monitoramento.",
              origem=Origem.CONTATO_INTRADOMICILIAR)
    s.avaliacao_clinica(antonia, chegada, Forma.INDETERMINADA,
                        "Mancha hipocrômica na coxa, percebida há 2 meses.", 2,
                        foco="Esposa de caso índice multibacilar em tratamento.")

    # Notificado que nunca voltou para a primeira dose.
    raimundo = s.pessoa("Raimundo Nonato Alves", Sexo.MASCULINO, 60, 3, estado_civil=casado)
    ficha = s.diagnosticar(
        raimundo, s.dia(35), forma=Forma.INDETERMINADA, esquema=Esquema.PQT_U, grau=0,
        queixa="Mancha clara nas costas, com dormência.", meses=5,
    )
    s.contato(ficha, "Maria Aparecida Alves", Sexo.FEMININO, 58, Parentesco.CONJUGE,
              Teste.NAO_REAGENTE)

    # Esquema completo aguardando alta: PQT-U, sexta dose há 5 dias.
    luzia = s.pessoa("Luzia Ferreira Gomes", Sexo.FEMININO, 41, 0)
    ficha = s.diagnosticar(
        luzia, _notificacao(s, 5, 6), forma=Forma.INDETERMINADA, esquema=Esquema.PQT_U,
        grau=0, queixa="Mancha esbranquiçada na coxa.", meses=6,
    )
    s.doses(ficha, 6)
    s.contato(ficha, "Davi Gomes Ferreira", Sexo.MASCULINO, 19, Parentesco.FILHO,
              Teste.NAO_REAGENTE)

    # Talidomida, mulher de 30 anos, validação do mês feita: a farmácia libera.
    ana = s.pessoa("Ana Paula Souza Martins", Sexo.FEMININO, 30, 1, estado_civil=casado)
    ficha = s.diagnosticar(
        ana, _notificacao(s, 8, 7), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB, grau=1,
        queixa="Placas avermelhadas no tronco e formigamento nos pés.", meses=10,
    )
    s.doses(ficha, 7)
    inicio = s.dia(60)
    s.reacao(ficha, TipoReacao.TIPO_2, inicio, Medicacao.TALIDOMIDA)
    s.validacoes_mensais(ana, inicio, mes_corrente=True)
    s.psicologia(ana, s.dia(50), "Ansiedade com a reação e medo de engravidar.")
    s.contato(ficha, "Thiago Martins", Sexo.MASCULINO, 33, Parentesco.CONJUGE,
              Teste.NAO_REAGENTE)

    # Talidomida, mulher de 27 anos, sem a validação deste mês: a farmácia bloqueia.
    juliana = s.pessoa("Juliana Martins Rocha", Sexo.FEMININO, 27, 2)
    ficha = s.diagnosticar(
        juliana, _notificacao(s, 15, 2), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB, grau=0,
        queixa="Manchas avermelhadas nos braços que doem ao toque.", meses=7,
    )
    s.doses(ficha, 2)
    inicio = s.dia(40)
    s.reacao(ficha, TipoReacao.TIPO_2, inicio, Medicacao.TALIDOMIDA)
    s.validacoes_mensais(juliana, inicio, mes_corrente=False)
    s.contato(ficha, "Sônia Martins Rocha", Sexo.FEMININO, 52, Parentesco.MAE,
              Teste.NAO_REAGENTE)

    # Talidomida aos 61 anos: a regra de planejamento familiar não se aplica.
    graca = s.pessoa("Maria das Graças Oliveira", Sexo.FEMININO, 61, 3, estado_civil=casado)
    ficha = s.diagnosticar(
        graca, _notificacao(s, 3, 9), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB, grau=1,
        queixa="Manchas no rosto e nos braços, pés dormentes.", meses=18,
    )
    s.doses(ficha, 9)
    s.reacao(ficha, TipoReacao.TIPO_2, s.dia(90), Medicacao.TALIDOMIDA)
    s.contato(ficha, "Manoel Oliveira", Sexo.MASCULINO, 64, Parentesco.CONJUGE,
              Teste.NAO_REAGENTE)

    # Reação Tipo 1 com prednisona, décima dose há 20 dias (ainda em dia).
    pedro = s.pessoa("Pedro Henrique Costa", Sexo.MASCULINO, 34, 0, estado_civil=casado)
    ficha = s.diagnosticar(
        pedro, _notificacao(s, 20, 10), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB, grau=1,
        queixa="Manchas no dorso e dormência nas mãos.", meses=12,
    )
    s.doses(ficha, 10)
    s.reacao(ficha, TipoReacao.TIPO_1, s.dia(45), Medicacao.PREDNISONA)
    s.psicologia(pedro, s.dia(30), "Afastou-se do trabalho por medo do preconceito.")
    camila = s.contato(ficha, "Camila Costa", Sexo.FEMININO, 31, Parentesco.CONJUGE,
                       Teste.REAGENTE)
    s.monitorar(camila, 3)
    s.monitorar(camila, 6)


def _encerrados(s: Simulacao) -> None:
    casado = Pessoa.EstadoCivil.CASADO

    # Pós-alta há 2 anos: anos 1 e 2 do controle quinquenal negativos.
    sebastiao = s.pessoa("Sebastião Rodrigues", Sexo.MASCULINO, 58, 1, estado_civil=casado)
    ficha = s.diagnosticar(
        sebastiao, _notificacao(s, 2 * 365 + 41, 12), forma=Forma.DIMORFA,
        esquema=Esquema.PQT_MB, grau=0, queixa="Placas no tronco há 1 ano.", meses=12,
    )
    s.doses(ficha, 12)
    s.curar(ficha, 0)
    s.pos_alta(ficha, 1)
    s.pos_alta(ficha, 2)
    zuleide = s.contato(ficha, "Zuleide Rodrigues", Sexo.FEMININO, 55, Parentesco.CONJUGE,
                        Teste.REAGENTE)
    for mes in (3, 6, 12):
        s.monitorar(zuleide, mes)

    # Pós-alta há 14 meses, baciloscopia positiva no ano 1: suspeita de falência.
    terezinha = s.pessoa("Terezinha de Jesus Barbosa", Sexo.FEMININO, 66, 2)
    ficha = s.diagnosticar(
        terezinha, _notificacao(s, 421, 12), forma=Forma.VIRCHOWIANA, esquema=Esquema.PQT_MB,
        grau=1, queixa="Nódulos nas orelhas e pernas inchadas.", meses=30,
    )
    s.doses(ficha, 12)
    s.curar(ficha, 1)
    s.pos_alta(ficha, 1, positiva=True)
    s.contato(ficha, "Francisco Barbosa Neto", Sexo.MASCULINO, 40, Parentesco.FILHO,
              Teste.NAO_REAGENTE)

    # Recidiva: curado há 7 anos, cumpriu os 5 anos de controle e voltou a adoecer.
    jose = s.pessoa("José Carlos Mendes", Sexo.MASCULINO, 63, 3, estado_civil=casado)
    antiga = s.diagnosticar(
        jose, _notificacao(s, 7 * 365 + 31, 12), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB,
        grau=2, queixa="Manchas pelo corpo e mão direita em garra.", meses=20,
    )
    s.doses(antiga, 12)
    s.curar(antiga, 2)
    for ano in range(1, 6):
        s.pos_alta(antiga, ano)
    s.contato(antiga, "Lúcia Helena Mendes", Sexo.FEMININO, 60, Parentesco.CONJUGE,
              Teste.NAO_REAGENTE)
    nova = s.diagnosticar(
        jose, _notificacao(s, 22, 2), forma=Forma.DIMORFA, esquema=Esquema.PQT_MB, grau=2,
        queixa="Manchas novas no tronco, sete anos após a cura.", meses=3, recidiva=True,
    )
    s.doses(nova, 2)
    s.reacao(nova, TipoReacao.TIPO_1, nova.data_notificacao - timedelta(days=10),
             Medicacao.PREDNISONA)
    s.fisioterapia(jose, nova.data_notificacao, 2)

    # Abandono: três doses e não voltou mais.
    marcos = s.pessoa("Marcos Vinícius Araújo", Sexo.MASCULINO, 29, 0)
    ficha = s.diagnosticar(
        marcos, s.dia(300), forma=Forma.TUBERCULOIDE, esquema=Esquema.PQT_PB, grau=0,
        queixa="Mancha avermelhada na perna.", meses=4,
    )
    s.doses(ficha, 3)
    s.encerrar(ficha, s.dia(150), Alta.ABANDONO)
    s.contato(ficha, "Vera Lúcia Araújo", Sexo.FEMININO, 55, Parentesco.MAE,
              Teste.NAO_REAGENTE)

    # Óbito durante o tratamento.
    benedito = s.pessoa("Benedito Silva Neves", Sexo.MASCULINO, 78, 1)
    ficha = s.diagnosticar(
        benedito, s.dia(200), forma=Forma.VIRCHOWIANA, esquema=Esquema.PQT_MB, grau=2,
        queixa="Nódulos no rosto, feridas nos pés.", meses=36,
    )
    s.doses(ficha, 4)
    s.encerrar(ficha, s.dia(100), Alta.OBITO)
    s.contato(ficha, "Rosa Maria Neves", Sexo.FEMININO, 50, Parentesco.FILHO,
              Teste.NAO_REAGENTE)

    # Transferida para outro serviço.
    claudia = s.pessoa("Cláudia Regina Nunes", Sexo.FEMININO, 44, 2)
    ficha = s.diagnosticar(
        claudia, s.dia(100), forma=Forma.TUBERCULOIDE, esquema=Esquema.PQT_U, grau=0,
        queixa="Placa no braço com perda de pelos.", meses=6,
    )
    s.doses(ficha, 2)
    s.encerrar(ficha, s.dia(60), Alta.TRANSFERENCIA)
    s.contato(ficha, "Felipe Nunes", Sexo.MASCULINO, 20, Parentesco.FILHO, Teste.NAO_REAGENTE)

    # Erro de diagnóstico: a biópsia desfez a suspeita depois da primeira dose.
    rafael = s.pessoa("Rafael Teixeira Moura", Sexo.MASCULINO, 36, 3, estado_civil=casado)
    ficha = s.diagnosticar(
        rafael, s.dia(60), forma=Forma.INDETERMINADA, esquema=Esquema.PQT_PB, grau=0,
        queixa="Mancha clara no braço.", meses=3,
    )
    s.doses(ficha, 1)
    s.exame(
        rafael, Exame.BIOPSIA, s.dia(58), concluido=s.dia(42),
        resultado=InvestigacaoLaboratorial.ResultadoConclusao.NEGATIVO,
        laudo={"achado": "Dermatite inespecífica, sem granuloma nem BAAR."},
    )
    s.encerrar(ficha, s.dia(40), Alta.ERRO_DIAGNOSTICO)
    s.contato(ficha, "Bruna Moura", Sexo.FEMININO, 30, Parentesco.CONJUGE, Teste.NAO_REAGENTE)


def _recepcao(s: Simulacao) -> None:
    # Suspeita em investigação: consultada, baciloscopia aguardando resultado.
    fernanda = s.pessoa("Fernanda Lima Castro", Sexo.FEMININO, 33, 0)
    s.triagem(fernanda, s.dia(3), "Mancha clara no antebraço com dormência.")
    s.avaliacao_clinica(fernanda, s.dia(3), Forma.INDETERMINADA,
                        "Mancha hipocrômica no antebraço há 5 meses.", 5)
    s.exame(fernanda, Exame.BACILOSCOPIA, s.dia(3))

    # Chegou hoje, ainda não consultado.
    carlos = s.pessoa("Carlos Eduardo Pinto", Sexo.MASCULINO, 47, 1)
    s.triagem(carlos, s.hoje, "Dormência nos pés há 4 meses.",
              origem=Origem.DEMANDA_ESPONTANEA)

    # Gestante no segundo trimestre em investigação.
    patricia = s.pessoa("Patrícia Alves Moreira", Sexo.FEMININO, 26, 2, gestante=True,
                        trimestre=2)
    s.triagem(patricia, s.dia(1), "Placa avermelhada na perna, gestante de 5 meses.")
    s.avaliacao_clinica(patricia, s.dia(1), Forma.TUBERCULOIDE,
                        "Placa eritematosa na perna há 3 meses.", 3)

    # Descartados no balcão: continuam no banco para a estatística de produtividade.
    roberto = s.pessoa("Roberto Freitas Lima", Sexo.MASCULINO, 50, 3)
    s.triagem(roberto, s.dia(10),
              "Lesão compatível com pitiríase versicolor; orientado a procurar a UBS.",
              origem=Origem.DEMANDA_ESPONTANEA, descartar=True)
    sandra = s.pessoa("Sandra Maria Lopes", Sexo.FEMININO, 39, 0)
    s.triagem(sandra, s.dia(6),
              "Vitiligo já diagnosticado, sem alteração de sensibilidade.",
              origem=Origem.DEMANDA_ESPONTANEA, descartar=True)


# --------------------------------------------------------------------------
# Verificação da matriz
# --------------------------------------------------------------------------

#: Situações que só existem com ficha SINAN.
SITUACOES_DE_TRATAMENTO: Final = frozenset(
    {Status.EM_TRATAMENTO, Status.POS_ALTA, Status.ABANDONO, Status.OBITO, Status.TRANSFERIDO}
)


def verificar_consistencia(hoje: date | None = None) -> list[str]:
    """Confere cada pessoa contra `.context/04-DADOS-POR-ETAPA.md`.

    Returns:
        Uma linha por incoerência, com o nome da pessoa. Lista vazia é banco coerente.
    """
    referencia = hoje or timezone.localdate()
    return [
        f"{pessoa.nome_completo} ({pessoa.get_status_geral_display()}): {problema}"
        for pessoa in Pessoa.objects.select_related("unidade").order_by("nome_completo")
        for problema in _problemas_da_pessoa(pessoa, referencia)
    ]


def _problemas_da_pessoa(pessoa: Pessoa, hoje: date) -> Iterator[str]:
    if not (pessoa.unidade_id and pessoa.acs_referencia and pessoa.endereco):
        yield "cadastro sem endereço, UBS ou ACS"

    fichas = list(pessoa.confirmacoes_diagnostico.all())
    triagens = pessoa.triagens.all()

    if fichas:
        define = confirmacao_que_define_a_situacao(pessoa)
        assert define is not None
        esperado = situacao_do_tratamento(define)
        if pessoa.status_geral != esperado:
            yield f"a ficha SINAN indica a situação {esperado}"
        yield from _jornada_diagnostica(pessoa, min(f.data_notificacao for f in fichas))
        for ficha in fichas:
            yield from _problemas_da_ficha(pessoa, ficha, hoje)
        return

    if pessoa.status_geral in SITUACOES_DE_TRATAMENTO:
        yield "situação de tratamento sem ficha SINAN"
    elif pessoa.status_geral == Status.SUSPEITO:
        if not triagens.filter(
            desfecho=AtendimentoTriagem.Desfecho.ENCAMINHADO_CONSULTA
        ).exists():
            yield "suspeito sem triagem encaminhada à consulta"
    elif pessoa.status_geral == Status.DESCARTADO:
        if not triagens.filter(desfecho=AtendimentoTriagem.Desfecho.DESCARTADO).exists():
            yield "descartado sem triagem descartada nem alta por erro de diagnóstico"
    elif pessoa.status_geral == Status.CONTATO:
        if not pessoa.vinculos_como_contato.exists():
            yield "contato sem vínculo com paciente índice"
    elif pessoa.status_geral == Status.MONITORAMENTO and not (
        pessoa.vinculos_como_contato.filter(resultado_teste_rapido=Teste.REAGENTE).exists()
    ):
        yield "em monitoramento sem teste rápido reagente"


def _jornada_diagnostica(pessoa: Pessoa, primeira_notificacao: date) -> Iterator[str]:
    fim_do_dia = Simulacao.instante(primeira_notificacao + timedelta(days=1), 0)
    if not pessoa.triagens.filter(data_hora_atendimento__lt=fim_do_dia).exists():
        yield "notificado sem triagem anterior à notificação"
    if not Lesao.objects.filter(
        avaliacao_clinica__pessoa=pessoa,
        avaliacao_clinica__data_hora_avaliacao_clinica__lt=fim_do_dia,
    ).exists() and not pessoa.confirmacoes_diagnostico.filter(
        forma_clinica=Forma.NEURAL_PURA
    ).exists():
        yield "notificado sem avaliação clínica com lesão no body map"
    if not pessoa.avaliacoes_neurologicas.filter(momento_avaliacao=Momento.INICIAL).exists():
        yield "notificado sem ANS inicial"
    if not pessoa.investigacoes_laboratoriais.filter(
        tipo_exame=Exame.BACILOSCOPIA, status=InvestigacaoLaboratorial.Status.CONCLUIDO
    ).exists():
        yield "notificado sem baciloscopia concluída"
    if not pessoa.atendimentos_multidisciplinares.filter(
        especialidade=Especialidade.SERVICO_SOCIAL
    ).exists():
        yield "notificado sem atendimento do Serviço Social"
    if not pessoa.contatos_rastreados.exists():
        yield "notificado sem nenhum contato mapeado"


def _problemas_da_ficha(
    pessoa: Pessoa, ficha: ConfirmacaoDiagnostico, hoje: date
) -> Iterator[str]:
    rotulo = f"ficha de {ficha.data_notificacao:%d/%m/%Y}"
    doses = list(ficha.doses.order_by("numero_dose"))
    previstas = DOSES_PREVISTAS.get(ficha.esquema_terapeutico, 12)

    if [d.numero_dose for d in doses] != list(range(1, len(doses) + 1)):
        yield f"{rotulo}: doses fora de sequência"
    if len(doses) > previstas:
        yield f"{rotulo}: {len(doses)} doses para um esquema de {previstas}"
    datas = [d.data_visita for d in doses]
    if datas != sorted(datas) or (datas and datas[0] < ficha.data_notificacao):
        yield f"{rotulo}: datas das doses fora de ordem ou anteriores à notificação"

    if ficha.data_alta is None:
        return
    if datas and ficha.data_alta < datas[-1]:
        yield f"{rotulo}: alta anterior à última dose"
    if ficha.tipo_alta != Alta.CURA:
        return

    if len(doses) < previstas:
        yield f"{rotulo}: alta por cura com {len(doses)} de {previstas} doses"
    if not pessoa.avaliacoes_neurologicas.filter(momento_avaliacao=Momento.ALTA).exists():
        yield f"{rotulo}: alta por cura sem ANS de alta"
    anos_completos = min(5, (hoje - ficha.data_alta).days // 365)
    feitos = set(ficha.acompanhamentos_pos_alta.values_list("ano_acompanhamento", flat=True))
    faltando = [ano for ano in range(1, anos_completos + 1) if ano not in feitos]
    if faltando:
        yield f"{rotulo}: controle quinquenal sem os anos {faltando}"
