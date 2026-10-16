"""Middleware que define o banco de cada requisição (ADR 08).

Fica logo depois do `AuthenticationMiddleware`: só então se sabe quem é a conta, e a
conta decide o banco (`bancos.banco_do_usuario`). Tudo o que a view consultar dentro
da requisição vai para esse banco, e o contexto volta ao `default` ao fim dela,
mesmo que a view tenha levantado exceção.

Conta autenticada sem banco recebe 403 antes de chegar à view. Ela não pode cair no
`default`: o teste dela se misturaria, em silêncio, com os dados do desenvolvedor.
"""

from __future__ import annotations

from collections.abc import Callable

from django.contrib.auth.models import User
from django.http import HttpRequest, HttpResponseBase, JsonResponse

from vigilancia.bancos import banco_do_usuario, usando_banco

# A sessão precisa responder mesmo à conta sem banco: é por ela que o frontend
# descobre que deve mostrar o login, e que a conta consegue sair.
CAMINHOS_ISENTOS = ("/api/sessao/", "/api-auth/")

# Corpo do 403 de quem não tem banco: o `detail` é o que a tela de login exibe, e
# o `codigo` deixa o frontend distinguir este 403 de uma sessão expirada.
CORPO_SEM_BANCO = {
    "detail": "Esta conta não tem banco de testes neste ambiente. Fale com o desenvolvedor.",
    "codigo": "sem_banco_de_teste",
}


class TenantMiddleware:
    """Roteia a requisição para o banco da conta autenticada."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponseBase]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponseBase:
        usuario = request.user
        # Anônimo só alcança o login e respostas 403 do `IsAuthenticated`; nada
        # clínico é lido, e o `default` basta.
        if not isinstance(usuario, User):
            return self.get_response(request)

        banco = banco_do_usuario(usuario)
        if banco is None:
            if request.path.startswith(CAMINHOS_ISENTOS):
                return self.get_response(request)
            return JsonResponse(CORPO_SEM_BANCO, status=403)

        with usando_banco(banco, usuario):
            return self.get_response(request)
