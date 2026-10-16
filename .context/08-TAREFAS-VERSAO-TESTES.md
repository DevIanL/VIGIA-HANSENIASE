# Roteiro Sequencial de Tarefas de Implementação (Tasks)

Este documento guia a execução técnica, do início ao fim, de quatro entregas: o ambiente de
homologação, o isolamento por testador, o botão de feedback e o sistema de logs. As regras estão em
`07-REGRAS-VERSAO-TESTES.md`.

**Ritmo (regra de ouro do `CLAUDE.md`):** uma tarefa por vez.
1. Implementar.
2. Verificar: ruff/mypy/pytest no backend; `npm run build` e `npm run lint` no frontend.
3. Confirmar com o usuário que está rodando bem.
4. Fazer um commit e o `git push`.
5. Marcar `[x]` aqui.

---

## FASE 0: Especificação

- [x] **Tarefa 0: Especificação ajustada**
  - Atualizar `06`, `07` e `08`: um banco por testador, conta = banco, coorte populada uma vez e
    feedback com tipo.
  - Criar o ADR 08 em `DECISOES.md`.

---

## FASE 1: Infraestrutura (executada pelo usuário)

- [x] **Tarefa 1.1: DNS do subdomínio**
  - Criar, no painel de DNS de `nodebahia.com.br`, um registro `A` com nome `teste`, apontando para
    o IP público da VPS.
  - **Verificação:** `nslookup teste.nodebahia.com.br` devolve o IP da VPS.

> O proxy HTTPS e o certificado ficam na Tarefa 5.3, porque precisam do container no ar. Os
> arquivos `.env` são criados nas tarefas que introduzem cada variável (4.1 e 5.1).

---

## FASE 2: Roteamento de Banco por Testador (Django)

- [x] **Tarefa 2.1: Preparar o terreno (sem mudança de comportamento)**
  - Migração `0011_normalizar_texto_legado.py`: as consultas usam `schema_editor.connection.alias`.
  - Os `transaction.atomic()` de `views.py` (`PossuiContatoViewSet.cadastrar`) e de
    `popular_simulacao.py` passam a declarar o banco
    (`using=router.db_for_write(...)`).
  - **Verificação:** a suíte inteira do pytest continua verde.
- [x] **Tarefa 2.2: Bancos, contexto e router**
  - `settings.py` lê `BANCOS_TESTE` e acrescenta um alias por testador (`vigia_db_<nome>`), além de
    registrar `DATABASE_ROUTERS`.
  - Criar `vigilancia/bancos.py` com:
    * o `ContextVar` do banco e do usuário;
    * `banco_atual()` e `usuario_atual()`;
    * `usando_banco(alias)`;
    * `banco_do_usuario(user)`.
  - Criar `vigilancia/routers.py` (`TenantRouter`), com os métodos `db_for_read`, `db_for_write`,
    `allow_relation` e `allow_migrate`, e os modelos centrais no `default`.
  - Criar `core/settings_testes.py`, com um alias `amanda` fixo para o pytest.
  - **Verificação:** os testes de `test_roteamento.py` cobrem conta → banco, central → `default`,
    contexto aninhado e conta sem banco.
- [x] **Tarefa 2.3: Middleware e sessão**
  - Criar `vigilancia/middleware.py` (`TenantMiddleware`), registrado depois do
    `AuthenticationMiddleware`.
  - Conta sem banco recebe 403 (JSON), com isenção de `/api/sessao/` e `/api-auth/`.
  - `SessaoView` recusa o login de conta sem banco e devolve `banco` no GET.
  - **Verificação:** um pytest ponta a ponta mostra que a pessoa criada pela Amanda existe só no
    banco dela e que a conta sem banco é recusada.
- [x] **Tarefa 2.4: Espelho de usuários e criação dos bancos**
  - `espelhar_usuarios` copia os usuários do `default` para cada banco de teste. Signals de `User`
    mantêm as cópias atualizadas.
  - Novo comando `preparar_bancos`: cria os bancos que faltam, migra todos e espelha os usuários.
  - `entrypoint.sh` chama `preparar_bancos` no lugar de `migrate`.
  - **Verificação:** com `BANCOS_TESTE` no `.env` local:
    1. `\l` mostra os três bancos.
    2. Logado como `amanda`, uma ANS é gravada (FK do profissional aceita).
- [x] **Tarefa 2.5: Simulação por banco e Celery**
  - `popular_simulacao` ganha `--db=<banco>` e `--se-vazio`. A trava de `DEBUG` passa a liberar os
    bancos de teste.
  - A task `verificar_atrasos_pqt` percorre o `default` e cada banco de teste.
  - **Verificação:**
    * `--db=amanda --se-vazio` duas vezes: a segunda não faz nada.
    * `--db=leo --zerar --sim` não toca no banco da Amanda.

---

## FASE 3: Observabilidade, Feedback e Auditoria

- [x] **Tarefa 3.1: Modelos de Feedback e Auditoria**
  - Criar `FeedbackTeste` e `RegistroAuditoria`, só no `default`, e registrá-los no admin (o painel
    do desenvolvedor).
  - **Verificação:** as tabelas existem no `default` e não existem em `vigia_db_amanda`.
- [x] **Tarefa 3.2: Logs físicos do backend**
  - `LOGGING` em `settings.py`: os erros 500 vão para `logs/erros_backend.log` e o logger do
    frontend para `logs/erros_frontend.log`.
  - Pasta `logs/` no `.gitignore` e no `.dockerignore`.
  - **Verificação:** um erro forçado aparece no arquivo.
- [x] **Tarefa 3.3: Endpoints de Feedback e de Logs do Frontend**
  - `POST /api/feedbacks/`: só criação; usuário e banco vêm do servidor.
  - `POST /api/logs/frontend/`: grava o relato de exceção do cliente no arquivo de log.
  - **Verificação:** pytest mostra o feedback da Amanda gravado no `default` com `banco="amanda"`.
- [x] **Tarefa 3.4: Trilha de auditoria com Signals**
  - Criar `vigilancia/signals.py`, com `post_save` e `post_delete` de `Pessoa`, `RegistroDose` e
    `AvaliacaoNeurologica`.
  - Gravar com `.using("default")` em `transaction.on_commit`, apenas quando houver usuário no
    contexto.
  - **Verificação:** pytest confere ação, banco e usuário.

---

## FASE 4: Interface de Feedback e Tratamento de Erros (React)

- [x] **Tarefa 4.1: Botão flutuante de feedback**
  - Criar `frontend/.env.development` (`VITE_ENABLE_FEEDBACK=false`), `frontend/.env.production`
    (`VITE_ENABLE_FEEDBACK=true`) e a tipagem em `src/vite-env.d.ts`.
  - Criar `componentes/BotaoFeedback.tsx` e montá-lo no `Layout` (só em telas autenticadas):
    * modal com tipo e mensagem;
    * `window.location.pathname` capturado no envio;
    * envio por `POST /api/feedbacks/`.
  - O painel lateral exibe o banco de testes da sessão.
  - **Verificação:** `npm run build` e `npm run lint`; o feedback enviado aparece no admin.
- [x] **Tarefa 4.2: Barreira de erros (ErrorBoundary)**
  - Criar `componentes/BarreiraDeErros.tsx`, que envolve a aplicação em `main.tsx`. Ele envia
    `POST /api/logs/frontend/` e mostra uma tela de aviso.
  - A mensagem de servidor indisponível deixa de citar `localhost` fora do desenvolvimento.
  - **Verificação:** um erro provocado temporariamente mostra a tela de aviso e gera a linha em
    `erros_frontend.log`.

---

## FASE 5: Produção, Deploy e Homologação Final

- [x] **Tarefa 5.1: Backend de produção**
  - Acrescentar `gunicorn` e `whitenoise`.
  - Arquivos estáticos (`collectstatic` na imagem).
  - Proxy HTTPS (`SECURE_PROXY_SSL_HEADER`), cookies seguros e `CSRF_TRUSTED_ORIGINS` próprio.
  - Recusa da `SECRET_KEY` insegura.
  - Criar `.env.homologacao.example` na raiz, sem segredos. Fica na raiz, e não em
    `backend/`, porque é entregue pelo compose ao Postgres, ao backend e ao Celery, e
    porque nunca pode entrar no contexto de build da imagem.
  - **Verificação:** `manage.py check --deploy` com `DEBUG=0`.
- [x] **Tarefa 5.2: Frontend de produção e compose de homologação**
  - `frontend/Dockerfile.homologacao`: build estático + `nginx:alpine`.
  - `frontend/nginx.conf`: SPA e proxy de `/api/`, `/api-auth/`, `/admin/` e `/static/`.
  - `docker-compose.homologacao.yml`:
    * Postgres e Redis sem portas publicadas;
    * frontend em `127.0.0.1:8080`;
    * volumes nomeados;
    * `logs/` montado fora do container.
  - **Verificação:** o compose roda inteiro em `http://localhost:8080` (login, feedback e admin).
- [x] **Tarefa 5.3: Servidor e script de deploy**
  - `deploy/docker-compose.traefik.yml`: a VPS já tem um Traefik nas portas 80 e 443, servindo
    outros projetos. A versão de testes se registra nele por labels (rede `edge`, certresolver
    `le`), em vez de instalar nginx e certbot no host. O backend ganha o apelido exclusivo
    `vigia-backend`.
  - Passo a passo:
    1. Deploy key e clone.
    2. Criar o `.env.homologacao` a partir do example.
    3. `./deploy.sh`.
    4. `createsuperuser`.
    5. Criar as contas `amanda`, `leo` e `monique` no admin.
  - O passo a passo completo fica em `deploy/README.md`.
  - Criar a branch `homologacao`. Uma versão é publicada com `git push origin main:homologacao`.
  - Criar `deploy.sh` na raiz, executável. Ele:
    1. recusa rodar sem `.env.homologacao` ou fora da branch `homologacao`;
    2. faz `git pull --ff-only`;
    3. roda `up -d --build --remove-orphans --wait`;
    4. popula com `--se-vazio` cada banco listado em `BANCOS_TESTE`, lido do próprio
       `.env.homologacao`;
    5. limpa as imagens órfãs.
    As migrações e a criação dos bancos rodam sozinhas no `entrypoint.sh` (`preparar_bancos`).
    O `--se-vazio` só popula banco novo, para que o deploy preserve os testes em andamento.
- [ ] **Tarefa 5.4: Validação de ponta a ponta**
  - Acessar `https://teste.nodebahia.com.br` e confirmar que `http://` redireciona para HTTPS.
  - Entrar como Amanda e alterar dados de um paciente. Entrar como Leo e confirmar que nada mudou
    para ele.
  - Enviar um feedback pela interface e confirmar no admin que ele foi gravado no `default` com
    `banco=amanda`.
  - Conferir a trilha de auditoria no admin e os arquivos em `logs/`.
