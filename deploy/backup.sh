#!/usr/bin/env bash
# Backup diario da versao de testes (ADR 08; deploy/README.md, passo 9 e "Backup").
#
#   deploy/backup.sh      # o cron da VPS roda todo dia as 03:00 de Sao Paulo
#
# Cada execucao, pelo cron ou a mao, fica registrada em backups/backup.log.
#
# Grava backups/vigia-AAAA-MM-DD_HHMM.sql.gz com TODOS os bancos: o default (contas,
# feedbacks, auditoria) e o de cada testador, inclusive os que entrarem depois em
# BANCOS_TESTE. Apaga os backups com mais de DIAS_RETENCAO dias (padrao: 30).
#
# O dump sai com --clean --if-exists: restaurado, ele apaga e recria cada banco
# (passo a passo no README). Sem `postgres` e `template1`, que sao do proprio Postgres,
# nao tem nada do sistema e ja existem em qualquer servidor: incluidos, o --clean os
# apagaria e recriaria na restauracao. E com --no-role-passwords: o arquivo nao
# carrega o hash da senha do Postgres, e restaura-lo num servidor novo nao troca a
# senha que o .env.homologacao de la definiu.
#
# Os backups ficam na mesma VPS: protegem de um erro de operacao (um `down -v`, uma
# migracao ruim), nao da perda do servidor. Para uma copia fora dele, veja o README.
set -euo pipefail
umask 077    # o dump tem os dados clinicos: so o dono le

cd "$(dirname "$0")/.."
export TZ=America/Sao_Paulo    # nome do arquivo na hora local, como o resto do sistema

dias_retencao="${DIAS_RETENCAO:-30}"
pasta=backups
destino="$pasta/vigia-$(date +%F_%H%M).sql.gz"
parcial="$destino.parcial"

# Um dump interrompido nunca fica com o nome de um backup valido.
trap 'rm -f "$parcial"' EXIT
trap 'echo "$(date "+%F %T") backup FALHOU (linha $LINENO de deploy/backup.sh)"' ERR

mkdir -p "$pasta"
# O registro e feito aqui, e nao na linha do cron: um `>> backups/backup.log` no
# crontab falharia antes de o script rodar se a pasta tivesse sido apagada.
exec > >(tee -a "$pasta/backup.log") 2>&1

usuario=$(grep -E '^POSTGRES_USER=' .env.homologacao | cut -d= -f2-)

docker compose -f docker-compose.homologacao.yml exec -T db \
    pg_dumpall -U "$usuario" --clean --if-exists --no-role-passwords \
        --exclude-database=postgres --exclude-database=template1 \
    | gzip > "$parcial"
gzip -t "$parcial"
mv "$parcial" "$destino"

# So os arquivos que este script gera; nada mais da pasta e apagado.
find "$pasta" -maxdepth 1 -name 'vigia-*.sql.gz' -mtime "+$dias_retencao" -delete

echo "$(date '+%F %T') backup ok: $destino ($(du -h "$destino" | cut -f1))"
