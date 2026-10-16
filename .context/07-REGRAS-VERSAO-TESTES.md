# Regras Técnicas e Arquiteturais da Versão de Testes

## 1. Regras de Infraestrutura, Rede e Deploy

### 1.1 Segurança e Certificados
1. Todo o tráfego HTTP na porta `80` é redirecionado automaticamente para HTTPS na porta `443`.
   Quem faz isso é o Traefik que já roda na VPS, no entrypoint `web`.
2. O certificado SSL de `teste.nodebahia.com.br` é emitido e renovado automaticamente pelo
   Let's Encrypt, via o certresolver `le` do Traefik.
3. A versão de testes **não instala nada nas portas 80 e 443 do host**. Elas são do Traefik,
   que serve outros projetos. Ela se registra nele por labels
   (`deploy/docker-compose.traefik.yml`), com nomes de router e service exclusivos.
4. Apenas as portas `22`, `80` e `443` ficam abertas na VPS. Os containers de Postgres e Redis
   **não publicam portas**. O container do frontend publica apenas em `127.0.0.1:8080`, porque o
   Docker contorna o firewall quando a porta é publicada em todas as interfaces.
5. Com `DJANGO_DEBUG=0`, o backend se recusa a subir com a `SECRET_KEY` insegura de
   desenvolvimento. Cookies de sessão e CSRF são `Secure`.

### 1.2 Persistência e Volumes
1. As imagens do banco de dados PostgreSQL **jamais** armazenam dados no sistema de arquivos volátil
   do container.
2. É obrigatório o uso de volumes nomeados no Docker (`postgres_data`), para que reconstruções do
   container (`docker compose down` / `up`) preservem o que a equipe de testes inseriu.
3. O compose de homologação tem nome de projeto próprio (`vigia-homologacao`). Ele nunca
   compartilha volume com o ambiente de desenvolvimento.
4. **O deploy não apaga dados de testador.** A coorte simulada só é carregada em banco vazio
   (`popular_simulacao --se-vazio`). Zerar um banco é sempre um comando explícito
   (`popular_simulacao --db=<banco> --zerar`).

---

## 2. Regras de Isolamento Multi-Tenant (Django DB Routing)

### 2.1 Invisibilidade para o Frontend e Domínio
1. O aplicativo React/Vite não contém lógica de seleção de banco nem estado sobre "tenant". Ele pode
   **exibir** o banco informado por `GET /api/sessao/`, mas nunca o escolhe nem o envia.
2. Os modelos de dados clínicos em `vigilancia/models.py` **não podem ser alterados** para
   acrescentar chaves estrangeiras de Tenant (Zero schema cluttering).

### 2.2 Roteamento por Conta de Testador
1. Os bancos de teste são declarados em uma variável de ambiente:
   `BANCOS_TESTE=amanda,leo,monique`. Cada nome vira um alias em `DATABASES`, que aponta para
   `vigia_db_<nome>` no mesmo servidor Postgres. Com `BANCOS_TESTE` vazio (desenvolvimento local),
   só existe o `default` e o sistema se comporta exatamente como antes.
2. O banco de destino é determinado pela conta autenticada, nesta ordem:
   * conta cujo `username` é igual a um alias de `BANCOS_TESTE` → esse banco (`amanda` → `amanda`);
   * superusuário → banco `default`;
   * qualquer outra conta, com `BANCOS_TESTE` preenchido → **HTTP 403**
     (`codigo: "sem_banco_de_teste"`). O login dessa conta também é recusado. Ela **nunca** cai no
     `default` em silêncio, porque isso misturaria os dados de um testador com os do
     desenvolvedor.
3. O banco da requisição vive em um `contextvars.ContextVar`, definido pelo `TenantMiddleware`
   depois da autenticação e restaurado ao fim da requisição, mesmo em caso de erro.

### 2.3 Exceções Absolutas de Roteamento Central (`default`)
1. Os seguintes modelos **leem e escrevem obrigatoriamente no banco `default`**, qualquer que seja o
   banco ativo na requisição:
   * usuários, grupos, permissões, tipos de conteúdo, sessões e log do admin (apps `auth`,
     `contenttypes`, `sessions` e `admin`);
   * tabela de Feedbacks (`FeedbackTeste`);
   * tabela de Audit Trail (`RegistroAuditoria`).
2. `FeedbackTeste` e `RegistroAuditoria` só existem no `default`. Os demais modelos são migrados em
   todos os bancos.

### 2.4 Usuários Espelhados nos Bancos de Teste
1. As fichas clínicas (`AvaliacaoNeurologica`, `ValidacaoPlanejamentoFamiliar` e
   `AtendimentoMultidisciplinar`) guardam o `profissional_responsavel` como chave estrangeira para
   `auth_user`. O Postgres não tem chave estrangeira entre bancos.
2. Por isso, cada usuário do `default` é **copiado, com o mesmo id**, para cada banco de teste. A
   cópia guarda username, nome, e-mail e flags, com senha inutilizável. A autenticação continua
   sempre no `default`.
3. A cópia é atualizada automaticamente quando o usuário é salvo no `default`. Uma conta apagada no
   `default` é apenas desativada nas cópias, porque as fichas protegem (`PROTECT`) o registro.

### 2.5 Código Fora de Requisição
1. Todo `transaction.atomic()` declara o banco (`using=`). Sem isso, a transação se abre no
   `default` enquanto as gravações vão para o banco do testador, e o rollback deixa de valer.
2. Tarefas do Celery e comandos de manage não têm requisição. Eles escolhem o banco explicitamente
   com o context manager `usando_banco(alias)`. O motor de alertas percorre o `default` e cada
   banco de teste.
3. Migrações com `RunPython` usam o banco do `schema_editor`, nunca o roteado.

---

## 3. Regras de Observabilidade e Feedback Contextual

### 3.1 Exibição Condicional do Botão no Frontend
1. O componente de feedback flutuante só é renderizado se a variável de ambiente
   `VITE_ENABLE_FEEDBACK` estiver explicitamente definida como `'true'`.
2. Em desenvolvimento local (`.env.development`), essa variável é `'false'`. No build de produção
   (`.env.production`), é `'true'`.

### 3.2 Payload de Feedback
1. Todo feedback enviado via `POST /api/feedbacks/` contém:
   * `tipo`: `ERRO`, `SUGESTAO` ou `DUVIDA`, escolhido pelo testador;
   * `mensagem`: o relato do usuário;
   * `rota_atual`: extraída dinamicamente via `window.location.pathname`.
2. O servidor completa o registro com:
   * `usuario`, identificado pelo cookie da sessão;
   * `banco`, o banco ativo da requisição;
   * `criado_em`.
   O cliente nunca envia esses campos.
3. Os feedbacks são lidos e marcados como resolvidos no admin do Django, filtrando por tipo,
   testador e banco.

### 3.3 Trilha de Auditoria via Django Signals
1. Alterações em `Pessoa`, `RegistroDose` e `AvaliacaoNeurologica` disparam *Signals*
   (`post_save` e `post_delete`).
2. O Signal cria um `RegistroAuditoria` no banco `default` contendo:
   * a ação (`CREATED`, `UPDATED` ou `DELETED`);
   * o nome do modelo e o ID do registro;
   * o banco e o usuário;
   * os campos do registro em formato JSON.
3. O registro é gravado só depois que a transação do banco do testador é confirmada
   (`transaction.on_commit`). Uma gravação desfeita não deixa auditoria fantasma.
4. Só são auditadas ações de usuário, ou seja, gravações com usuário autenticado no contexto. Os
   comandos de carga, como `popular_simulacao`, não geram trilha.

### 3.4 Captura e Arquivamento de Erros (Logging)
1. Exceções não tratadas do backend (HTTP 500) são gravadas no arquivo `logs/erros_backend.log`. No
   servidor, a pasta `logs/` é montada fora do container e sobrevive a reconstruções.
2. Erros de renderização no React são capturados por uma barreira de erros (`ErrorBoundary`) e
   enviados via `POST /api/logs/frontend/`, que os grava em `logs/erros_frontend.log`.
