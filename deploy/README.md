# Versão de testes no servidor — passo a passo

Coloca o VigiaHanseníase no ar em **https://teste.nodebahia.com.br** para a equipe de
epidemiologia (Amanda, Leo e Monique), cada um com o próprio banco (ADR 08). Os
passos 1 a 9 são feitos uma vez; o dia a dia está em [Operação](#operação).

O servidor é a VPS da Oracle Cloud (`ssh oracle`, Ubuntu 24.04 ARM) que **já hospeda
outros projetos atrás de um Traefik**: a stack `/opt/stacks/traefik` ocupa as portas 80 e
443, faz o HTTPS com Let's Encrypt e roteia pela rede Docker `edge`. A versão de testes
**se registra nesse Traefik** (`deploy/docker-compose.traefik.yml`) e não instala nginx
nem certbot no host — eles disputariam as portas 80 e 443 e derrubariam os outros projetos.

---

## 1. DNS (Tarefa 1.1)

Registro **`A`** `teste` → IP da VPS no painel de `nodebahia.com.br`. Confira:

```bash
nslookup teste.nodebahia.com.br     # tem de devolver o IP da VPS
```

## 2. Firewall

Nada a fazer. O `iptables` da imagem Ubuntu da Oracle já libera 22, 80 e 443 e
rejeita o resto, e a lista de segurança da VCN já libera 80 e 443 (o Traefik responde
neles). **Não instale o ufw**: ele briga com as regras de `iptables` da Oracle. O
Postgres e o Redis da versão de testes não publicam porta, e o frontend publica só em
`127.0.0.1:8080`.

## 3. Docker

Já instalado na VPS. Num servidor novo:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER      # saia e entre de novo no SSH para valer
```

## 4. Código

O repositório é privado: a VPS lê por uma **deploy key só de leitura**.

```bash
ssh-keygen -t ed25519 -C "vps-homologacao" -f ~/.ssh/vigia_deploy -N ""
cat >> ~/.ssh/config <<'EOF'
Host github-vigia
    HostName github.com
    User git
    IdentityFile ~/.ssh/vigia_deploy
EOF
```

Cadastre a chave pública (`~/.ssh/vigia_deploy.pub`) em **GitHub → DevIanL/VIGIA-HANSENIASE →
Settings → Deploy keys**, sem "Allow write access" — ou, de uma máquina com o `gh`
autenticado: `gh repo deploy-key add vigia_deploy.pub --title vps-homologacao`. Depois:

```bash
sudo mkdir -p /opt/vigia-hanseniase && sudo chown $USER: /opt/vigia-hanseniase
git clone -b homologacao github-vigia:DevIanL/VIGIA-HANSENIASE.git /opt/vigia-hanseniase
cd /opt/vigia-hanseniase
```

## 5. Configuração (`.env.homologacao`)

```bash
cp .env.homologacao.example .env.homologacao && chmod 600 .env.homologacao
```

Troque os dois valores marcados com `TROQUE` (gere com
`python3 -c "import secrets; print(secrets.token_urlsafe(50))"`). O resto já vem certo
para `teste.nodebahia.com.br`. O arquivo fica só no servidor.

> **Defina a `POSTGRES_PASSWORD` antes da primeira subida.** O Postgres cria o usuário
> com a senha do primeiro `up`; trocá-la depois no arquivo não troca no banco.

## 6. Primeira subida

```bash
./deploy.sh
```

Na primeira vez demora alguns minutos (constrói as imagens). O backend cria
`vigia_db_amanda`, `vigia_db_leo` e `vigia_db_monique`, migra todos, e os três recebem
a coorte simulada. Confira na própria VPS:

```bash
curl -s http://127.0.0.1:8080/api/sessao/      # {"autenticado":false,...}
```

## 7. HTTPS

Nada a instalar: ao ver os labels do frontend, o Traefik pede o certificado ao Let's
Encrypt no primeiro acesso (`tlsChallenge`, porta 443) e o renova sozinho. O
redirecionamento `http://` → `https://` é global no entrypoint `web` do Traefik.

```bash
curl -sI https://teste.nodebahia.com.br | head -1      # HTTP/2 200
curl -sI http://teste.nodebahia.com.br | head -3       # 30x com Location: https://...
```

## 8. Contas

O superusuário (`admin`) é a sua conta: usa o banco `default`, onde ficam os feedbacks e
a auditoria. Os testadores são contas comuns com o **nome de usuário igual ao do banco**:

| Usuário | Banco |
|---|---|
| `amanda` | `vigia_db_amanda` |
| `leo` | `vigia_db_leo` |
| `monique` | `vigia_db_monique` |

Crie o superusuário com `createsuperuser` (comando abaixo) e os testadores no admin
(**https://teste.nodebahia.com.br/admin/** → Usuários → Adicionar), **sem** marcar
"Status de superusuário" e com o primeiro nome preenchido. Uma conta com outro nome é
recusada no login e nunca cai no seu banco. Cada conta é copiada sozinha para os bancos
de teste (o espelho de usuários).

```bash
docker compose -f docker-compose.homologacao.yml exec backend python manage.py createsuperuser
```

## 9. Backup automático

O `deploy/backup.sh` grava todos os bancos em `backups/` e apaga os de mais de 30 dias.
Cada execução fica registrada em `backups/backup.log`. Rode uma vez à mão e agende no
cron do usuário `ubuntu`. A VPS está em UTC, então `0 6` é 03:00 de São Paulo, antes do
alerta da PQT das 06:00.

```bash
cd /opt/vigia-hanseniase
deploy/backup.sh                     # ... backup ok: backups/vigia-AAAA-MM-DD_HHMM.sql.gz
( crontab -l 2>/dev/null; echo '0 6 * * * /opt/vigia-hanseniase/deploy/backup.sh >/dev/null 2>&1' ) | crontab -
crontab -l                           # confira a linha
```

---

## Operação

> Para **subir ou atualizar**, use sempre `./deploy.sh`: ele inclui o override do
> Traefik. Um `docker compose -f docker-compose.homologacao.yml up` sem o override
> recria o frontend sem os labels e tira o site do ar. Para `exec`, `logs` e `ps`, o
> arquivo principal sozinho basta.

### Publicar uma versão nova

Na sua máquina, com a alteração aprovada e na `main`:

```bash
git push origin main:homologacao
```

Na VPS:

```bash
cd /opt/vigia-hanseniase && ./deploy.sh
```

O deploy **preserva** os dados dos testadores. Só popula banco vazio.

### Ler os feedbacks e a auditoria

**https://teste.nodebahia.com.br/admin/** → *Feedbacks de Teste* (filtre por tipo,
testador e banco; marque "resolvido" na própria lista) e *Registros de Auditoria*.

### Erros

```bash
cd /opt/vigia-hanseniase
tail -f logs/erros_backend.log       # erros 500 do Django, com traceback
tail -f logs/erros_frontend.log      # telas que quebraram no navegador dos testadores
docker compose -f docker-compose.homologacao.yml logs -f backend
```

O `docker compose logs` guarda só os últimos 30 MB de cada container (3 arquivos de
10 MB, que giram sozinhos). Os erros ficam inteiros nos arquivos de `logs/`, que não
giram.

### Zerar o banco de um testador

Apaga os dados clínicos dele e recria a coorte simulada. As contas não são tocadas.

```bash
docker compose -f docker-compose.homologacao.yml exec backend \
    python manage.py popular_simulacao --db=leo --zerar --sim
```

### Acrescentar um testador

1. No `.env.homologacao`, acrescente o nome em `BANCOS_TESTE` (ex.: `amanda,leo,monique,carla`).
2. Rode `./deploy.sh`. Ele cria `vigia_db_carla`, migra e popula.
3. No admin, crie a conta `carla`.

### Olhar os dados de um testador direto no banco

```bash
docker compose -f docker-compose.homologacao.yml exec db psql -U vigia -d vigia_db_amanda
```

### Backup

Roda sozinho todo dia às 03:00 (passo 9). Para conferir, ou para fazer um agora:

```bash
cd /opt/vigia-hanseniase
tail backups/backup.log      # uma linha por execução: "backup ok" ou "backup FALHOU"
ls -lh backups/              # os dos últimos 30 dias
deploy/backup.sh             # um backup agora, antes de uma operação arriscada
```

Os backups ficam na mesma VPS. Eles protegem de um erro de operação, não da perda do
servidor. Para guardar uma cópia na sua máquina:

```bash
scp oracle:/opt/vigia-hanseniase/backups/vigia-AAAA-MM-DD_HHMM.sql.gz .
```

### Restaurar um backup

Volta **todos** os bancos ao momento do backup: contas, feedbacks, auditoria e o de
cada testador. O que foi registrado depois se perde, então o primeiro comando guarda o
estado atual.

```bash
cd /opt/vigia-hanseniase
deploy/backup.sh
docker compose -f docker-compose.homologacao.yml stop backend celery-worker celery-beat frontend
gunzip -c backups/vigia-AAAA-MM-DD_HHMM.sql.gz \
    | docker compose -f docker-compose.homologacao.yml exec -T db psql -U vigia -d postgres -q
./deploy.sh
```

A conexão é no banco `postgres` porque o backup apaga e recria os outros. Os únicos
erros esperados são `current user cannot be dropped` e `role "vigia" already exists`: o
usuário que restaura é o mesmo que o backup recria. Diante de qualquer outro erro, pare
e investigue antes de subir o sistema.
