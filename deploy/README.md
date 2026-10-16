# Versão de testes no servidor — passo a passo

Coloca o VigiaHanseníase no ar em **https://teste.nodebahia.com.br** para a equipe de
epidemiologia (Amanda, Leo e Monique), cada um com o próprio banco (ADR 08). Os
passos 1 a 10 são feitos uma vez; o dia a dia está em [Operação](#operação).

Supõe uma VPS **Ubuntu 22.04 ou 24.04** com acesso SSH de um usuário com `sudo`.

---

## 1. DNS (Tarefa 1.1)

No painel de DNS de `nodebahia.com.br`, crie um registro **`A`**:
- **Nome:** `teste`
- **Valor:** o IP público da VPS

Confira (pode levar de minutos a algumas horas para propagar):

```bash
nslookup teste.nodebahia.com.br     # tem de devolver o IP da VPS
```

O certificado do passo 8 só sai depois que isso responde certo.

## 2. Firewall

Só SSH, HTTP e HTTPS ficam abertos (`.context/07`, regra 1.1). O Postgres e o Redis
não publicam porta, e o frontend publica só em `127.0.0.1`.

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

## 3. Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER      # saia e entre de novo no SSH para valer
docker compose version             # precisa responder (plugin compose v2)
```

## 4. Código

O repositório é privado. Na VPS, crie uma chave só de leitura para ele:

```bash
ssh-keygen -t ed25519 -C "vps-homologacao" -f ~/.ssh/vigia_deploy -N ""
cat ~/.ssh/vigia_deploy.pub
```

No GitHub: **DevIanL/VIGIA-HANSENIASE → Settings → Deploy keys → Add deploy key**.
Cole a chave pública e **não** marque "Allow write access". Depois:

```bash
cat >> ~/.ssh/config <<'EOF'
Host github-vigia
    HostName github.com
    User git
    IdentityFile ~/.ssh/vigia_deploy
EOF

sudo mkdir -p /opt/vigia-hanseniase && sudo chown $USER: /opt/vigia-hanseniase
git clone -b homologacao github-vigia:DevIanL/VIGIA-HANSENIASE.git /opt/vigia-hanseniase
cd /opt/vigia-hanseniase
```

## 5. Configuração (`.env.homologacao`)

```bash
cp .env.homologacao.example .env.homologacao
python3 -c "import secrets; print(secrets.token_urlsafe(50))"   # para DJANGO_SECRET_KEY
python3 -c "import secrets; print(secrets.token_urlsafe(32))"   # para POSTGRES_PASSWORD
nano .env.homologacao
```

Troque os dois valores marcados com `TROQUE`. O resto já vem certo para
`teste.nodebahia.com.br`. O arquivo fica só no servidor: está no `.gitignore` e nunca
entra numa imagem.

> **Defina a `POSTGRES_PASSWORD` antes da primeira subida.** O Postgres cria o usuário
> com a senha do primeiro `up`; trocá-la depois no arquivo não troca no banco.

## 6. Primeira subida

```bash
chmod +x deploy.sh      # só se o git não tiver trazido o +x
./deploy.sh
```

Na primeira vez demora alguns minutos (constrói as imagens). O que acontece:
- O backend cria `vigia_db_amanda`, `vigia_db_leo` e `vigia_db_monique`, aplica as
  migrações em todos e só então passa a responder.
- Os três bancos recebem a coorte simulada, 38 pessoas cada.

Confira localmente na VPS antes de abrir para fora:

```bash
curl -s http://127.0.0.1:8080/api/sessao/      # {"autenticado":false,...}
```

## 7. nginx da VPS

```bash
sudo apt install -y nginx
sudo cp deploy/nginx/teste.nodebahia.com.br.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/teste.nodebahia.com.br.conf /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Agora `http://teste.nodebahia.com.br` já abre a tela de login, ainda sem cadeado.

## 8. Certificado HTTPS

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d teste.nodebahia.com.br --redirect -m SEU-EMAIL --agree-tos
```

O `--redirect` faz o nginx mandar todo `http://` para `https://` (regra 1.1). A
renovação é automática por um timer do sistema. Confira:

```bash
systemctl list-timers | grep certbot
sudo certbot renew --dry-run
```

## 9. Superusuário (você)

```bash
docker compose -f docker-compose.homologacao.yml exec backend python manage.py createsuperuser
```

É a sua conta. Ela usa o banco `default`, onde ficam os feedbacks e a auditoria, e não
o banco de nenhum testador. Lá dentro: **https://teste.nodebahia.com.br/admin/**.

## 10. Contas dos testadores

No admin: **Usuários → Adicionar usuário**, uma conta para cada pessoa:

| Usuário (exatamente assim) | Banco que vai usar |
|---|---|
| `amanda` | `vigia_db_amanda` |
| `leo` | `vigia_db_leo` |
| `monique` | `vigia_db_monique` |

- O **nome de usuário é o nome do banco**. Uma conta com outro nome é recusada no login,
  e nunca cai no seu banco.
- **Não** marque "Status de superusuário".
- Preencha o primeiro nome: é o que aparece na tela e na assinatura das fichas.
- Entregue cada senha individualmente.

Cada conta é copiada sozinha para os bancos de teste (o espelho de usuários). Não há
nada a rodar.

---

## Operação

### Publicar uma versão nova

Na sua máquina, depois que a alteração estiver aprovada e na `main`:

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
tail -f logs/erros_backend.log       # erros 500 do Django, com traceback
tail -f logs/erros_frontend.log      # telas que quebraram no navegador dos testadores
docker compose -f docker-compose.homologacao.yml logs -f backend
```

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

```bash
docker compose -f docker-compose.homologacao.yml exec -T db pg_dumpall -U vigia > backup-$(date +%F).sql
```
