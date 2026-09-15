"""Regras de transição de estado do paciente.

Ficam fora das views de propósito: a mesma transição precisa valer seja qual for a
porta por onde o dado entra — API, Django Admin, importação ou teste. View é
transporte, não é lugar de decidir o rumo clínico de uma pessoa.
"""

from __future__ import annotations

from vigilancia.models import AtendimentoTriagem, Pessoa

#: Situações em que a triagem ainda pode decidir o rumo da pessoa.
#:
#: Quem já está em tratamento, em monitoramento de contato ou em controle pós-alta
#: **não retrocede** por causa de um desfecho de recepção. Um paciente em PQT que
#: chega com uma queixa descartada continua em PQT; rebaixá-lo para "descartado" o
#: apagaria do motor de alertas e o mandaria para o abandono silencioso.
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
