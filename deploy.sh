#!/usr/bin/env bash
# Atualiza a versao de testes no servidor (ADR 08; .context/08, Tarefa 5.3).
#
#   ./deploy.sh
#
# 1. Traz a branch `homologacao` do GitHub.
# 2. Reconstroi e sobe os containers. O entrypoint do backend roda o
#    preparar_bancos: cria o banco de um testador novo, migra todos e espelha os
#    usuarios.
# 3. Popula com a coorte simulada so os bancos de testador ainda VAZIOS. Os testes
#    em andamento nunca sao apagados por um deploy (.context/07, regra 1.2).
#    Para zerar o banco de alguem, use o comando explicito descrito no README.
set -euo pipefail

cd "$(dirname "$0")"
# O override publica o frontend pelo Traefik que ja roda na VPS (rede `edge`).
compose=(docker compose -f docker-compose.homologacao.yml -f deploy/docker-compose.traefik.yml)

if [[ ! -f .env.homologacao ]]; then
    echo "Falta o .env.homologacao. Copie o modelo e preencha: deploy/README.md, passo 5." >&2
    exit 1
fi

# Um `git pull origin homologacao` em outra branch faria um merge dela ali.
branch=$(git rev-parse --abbrev-ref HEAD)
if [[ "$branch" != "homologacao" ]]; then
    echo "Este clone esta na branch '$branch'; o deploy so roda na 'homologacao'." >&2
    exit 1
fi

echo "==> Atualizando o codigo"
git pull --ff-only origin homologacao

echo "==> Reconstruindo e subindo os containers"
"${compose[@]}" up -d --build --remove-orphans --wait

echo "==> Populando os bancos de testador ainda vazios"
# A lista sai do proprio .env.homologacao: testador novo nao exige mexer aqui.
bancos=$(grep -E '^BANCOS_TESTE=' .env.homologacao | cut -d= -f2- | tr ',' ' ')
for banco in $bancos; do
    "${compose[@]}" exec -T backend python manage.py popular_simulacao --db="$banco" --se-vazio
done

# Cada --build deixa a imagem anterior sem nome; num VPS pequeno isso enche o disco.
docker image prune -f >/dev/null

echo "==> Pronto"
"${compose[@]}" ps
