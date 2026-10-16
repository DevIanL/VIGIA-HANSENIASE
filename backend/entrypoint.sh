#!/bin/sh
# Entrypoint comum aos tres servicos que usam esta imagem: backend, celery-worker
# e celery-beat. Espera o Postgres aceitar conexao de aplicacao e, so no servico
# que tiver RUN_MIGRATIONS=1, aplica as migracoes antes de entregar o controle ao
# CMD. O compose define essa variavel apenas no `backend` -- se os tres rodassem
# `migrate` em paralelo, disputariam a mesma tabela de controle do Django.
set -e

espera_banco() {
    tentativa=1
    while [ "$tentativa" -le 30 ]; do
        if python manage.py check --database default >/dev/null 2>&1; then
            return 0
        fi
        echo "Aguardando o Postgres... (tentativa $tentativa/30)"
        sleep 2
        tentativa=$((tentativa + 1))
    done
    echo "Postgres nao respondeu a tempo." >&2
    return 1
}

espera_banco

if [ "$RUN_MIGRATIONS" = "1" ]; then
    # Alem de migrar o `default`, cria e migra os bancos de teste de BANCOS_TESTE
    # e espelha os usuarios neles (ADR 08). Sem BANCOS_TESTE, equivale a `migrate`.
    echo "Preparando os bancos e aplicando migracoes..."
    python manage.py preparar_bancos
fi

# `exec` e deliberado: o processo do CMD vira o PID 1 e recebe o SIGTERM do
# `docker compose down` diretamente, sem ficar orfao atras do shell.
exec "$@"
