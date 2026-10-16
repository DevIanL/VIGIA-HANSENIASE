# CLAUDE.md — VigiaHanseníase

Sistema de gestão e controle epidemiológico para um **ambulatório de especialidade centralizado em
hanseníase**, que opera em "portas abertas" no período da manhã. Espelha internamente as fichas do
SINAN (sem integração com sistemas do governo — ADR 03), previne abandono de tratamento e controla
os contatos domiciliares.

---

## Regra de ouro

1. **Leia `.context/` e `DECISOES.md` antes de escrever qualquer código.** Eles são a
   especificação; este arquivo é apenas o guia operacional.
2. **Uma tarefa do `TASK.md` por vez.** Implementar → rodar a verificação que a própria tarefa
   define → reportar o resultado real (inclusive falhas) → **esperar a aprovação do usuário** antes
   de iniciar a próxima (decisão D5).
3. **Marcar `[x]` no `TASK.md`** ao concluir cada tarefa.
4. **Não inventar regra clínica.** O que a spec não define está na seção "Pendências" no fim deste
   arquivo — pergunte ao usuário em vez de adivinhar.
5. **Reformas e correções fora do `TASK.md` seguem o mesmo ritmo.** Uma alteração por vez →
   rodar a verificação (ruff/mypy/pytest no backend, `npm run build` e `npm run lint` no
   frontend) → **perguntar ao usuário se a alteração está rodando bem** → só depois do OK,
   **um commit por alteração aprovada** e `git push`. Nunca juntar duas reformas num commit
   nem commitar antes da confirmação.

---

## Comandos

Exemplos em Git Bash. No PowerShell troque por `.\.venv\Scripts\python.exe`.

```bash
# Infra — Postgres e Redis (decisão D3: modo recomendado para desenvolver)
docker compose up -d db redis
docker compose down                       # preserva os dados no volume postgres_data

# Aplicação inteira em container (ADR 07) — um comando sobe os seis serviços
docker compose up                         # backend, celery worker/beat, frontend, db, redis
docker compose up -d --build              # depois de mexer em Dockerfile, requirements.txt
                                          # ou entrypoint.sh (copiado no build, fora do bind mount)
docker compose logs -f backend
docker compose exec backend python manage.py createsuperuser
# As migrações são aplicadas sozinhas pelo backend/entrypoint.sh (via preparar_bancos,
# que também cria e migra os bancos de BANCOS_TESTE). O superusuário não: nenhuma
# credencial é versionada neste repositório.
# Os dois modos disputam as portas 8000 e 5173 — não rode os dois ao mesmo tempo.

# Versão de testes (ADR 08) — compose próprio, projeto `vigia-homologacao`, sem
# portas de Postgres/Redis e com o frontend só em 127.0.0.1:8080. Lê .env.homologacao
# (copiado de .env.homologacao.example; fora do git). Pode rodar junto com o dev.
docker compose -f docker-compose.homologacao.yml up -d --build --wait
docker compose -f docker-compose.homologacao.yml exec backend python manage.py createsuperuser
docker compose -f docker-compose.homologacao.yml down        # preserva os dados (volume)
# No servidor: ./deploy.sh (pull da branch homologacao + up + popula só banco vazio).
# Publicar uma versão: git push origin main:homologacao. Passo a passo em deploy/README.md.

# Backend
cd backend
./.venv/Scripts/python.exe manage.py runserver
./.venv/Scripts/python.exe manage.py makemigrations
./.venv/Scripts/python.exe manage.py migrate
./.venv/Scripts/python.exe manage.py createsuperuser
# Homologação (ADR 08): cria os bancos de BANCOS_TESTE que faltam, migra todos e
# espelha os usuários neles. Idempotente; sem BANCOS_TESTE equivale a `migrate`.
./.venv/Scripts/python.exe manage.py preparar_bancos

# Simulação — zera os dados clínicos e recria a coorte coerente (usuários são mantidos)
./.venv/Scripts/python.exe manage.py popular_simulacao --zerar
./.venv/Scripts/python.exe manage.py popular_simulacao --verificar   # só confere o banco
docker compose exec backend python manage.py popular_simulacao --zerar
# Homologação: --db escolhe o banco do testador (aceito também com DEBUG=0)
./.venv/Scripts/python.exe manage.py popular_simulacao --db=amanda --se-vazio  # só banco novo
./.venv/Scripts/python.exe manage.py popular_simulacao --db=leo --zerar --sim  # reset do Leo

# Qualidade — rodar a CADA tarefa de backend
./.venv/Scripts/python.exe -m ruff check .
./.venv/Scripts/python.exe -m mypy .
./.venv/Scripts/python.exe -m pytest

# Celery (Fase 3)
./.venv/Scripts/celery.exe -A core worker -l info

# Frontend
cd frontend
npm run dev
npm run build                             # roda tsc -b: a tipagem estrita quebra o build
npm run lint
```

**API:** `/api/` lista os 16 endpoints. O 16º é `feedbacks/` (homologação, só `POST`); o
`logs/frontend/` não é CRUD e fica fora do índice. Ela roda sob `IsAuthenticated`, então para usar a
interface navegável do DRF entre primeiro em `/api-auth/login/`. Crie o usuário com
`manage.py createsuperuser` — nenhuma credencial é versionada neste repositório.

**Portas:** backend `8000`, frontend `5173`, Postgres `5432`, Redis **`6380`** no host — a 6379 já
está ocupada por outro container nesta máquina. A versão de testes usa só `127.0.0.1:8080`
(nginx do frontend, que repassa `/api`, `/admin` e `/static` ao gunicorn).

---

## Estrutura

```
VIGIA-HANSENIASE/
├── .context/          Especificação: stack, minimundo clínico, dicionário de dados,
│                      dados obrigatórios por etapa (04-DADOS-POR-ETAPA.md) e a
│                      versão de testes (06–08; o roteiro dela vive no 08)
├── DECISOES.md        ADRs 01–08
├── deploy/            Versão de testes: override do Traefik da VPS, backup diário
│                      (backup.sh, no cron da VPS) e o passo a passo
├── deploy.sh          Atualiza a versão de testes no servidor
├── TASK.md            Roteiro de execução (14 tarefas em 4 fases)
├── backend/
│   ├── core/          Projeto Django: settings.py, urls.py, celery.py
│   └── vigilancia/    App de domínio: models, serializers, views, tasks, tests
└── frontend/src/      React 19 + TypeScript + Tailwind v3
```

---

## Decisões de arquitetura

| # | Tema | Decisão |
|---|---|---|
| D1 | Modelagem | 11 tabelas do dicionário **+ 4 entidades extras** (ADR 06) |
| D8 | Body map | `Lesoes` ganha colunas estruturadas: cor, prurido, perda de pelos e as 3 sensibilidades (térmica, dolorosa, tátil) em vez de texto livre. Entra na Tarefa 1.5 |
| D2 | Chave primária | `UUIDField(primary_key=True, default=uuid.uuid4, editable=False)` em todas |
| D3 | Ambiente dev | Postgres + Redis em Docker; Django e Vite rodando local. O ADR 07 acrescenta um segundo modo: `docker compose up` sobe a aplicação inteira em container |
| D4 | Autenticação | `django.contrib.auth.User` + Groups por perfil; DRF `SessionAuthentication` |
| D5 | Ritmo | Aprovação do usuário **por tarefa** do `TASK.md` |
| D6 | Testes | `pytest-django` apenas nas 4 regras clínicas críticas — exceção: o roteamento entre bancos (ADR 08) |
| D7 | App Django | `vigilancia` |
| D9 | Homologação | Um banco Postgres por testador (`BANCOS_TESTE`), conta = nome do banco, tabelas centrais no `default` e usuários espelhados (ADR 08). Roteiro em `.context/08` |

**Perfis (Groups do Django):** Médico, Enfermagem, Farmácia, Serviço Social, Fisioterapia.

---

## Convenções de código

### Backend

- **Nome de classe em `PascalCase`** (`UnidadeSaude`, `ConfirmacaoDiagnostico`) — exigência do ruff
  (N801) — com **`Meta.db_table` fixando o nome físico do dicionário** (`unidade_saude`,
  `confirmacao_diagnostico`). O banco fica idêntico ao dicionário; o Python fica idiomático.
- **Nomes de campo idênticos ao dicionário**, incluindo as PKs (`id_pessoa`, `id_unidade`, …).
- **Chaves estrangeiras:** o atributo Python leva o nome da entidade (`unidade`) com
  `db_column="id_unidade"`. A coluna no banco fica idêntica ao dicionário e o Python fica
  idiomático: `pessoa.unidade` é o objeto e `pessoa.unidade_id` é o UUID.
- **Domínios fechados são `models.TextChoices`**, nunca string livre: `status_geral`, `desfecho`,
  `forma_clinica`, `classificacao_operacional`, `tipo_alta`, etc.
- **`on_delete`:** `PROTECT` em toda FK que aponta para `Pessoa`, `UnidadeSaude` e
  `ConfirmacaoDiagnostico` — nunca apagar paciente ou histórico de tratamento por efeito colateral.
  `CASCADE` **só** em `Lesao → AvaliacaoClinica`, onde a lesão não existe fora da avaliação.
- **Campos de texto opcionais usam `blank=True`** (string vazia), não `null=True`. `null=True` fica
  para data, número e FK.
- **Texto gravado sempre na forma canônica** (`vigilancia/normalizacao.py`). Cada model
  herda `ModeloNormalizado` e declara `NORMALIZACAO` (campo → função): nomes, endereço e
  bairro com iniciais maiúsculas ("Maria da Silva"), acentos mantidos; telefone, cartão SUS
  e número SINAN só com dígitos (máscara é da tela); RG em maiúsculo sem pontuação; texto
  clínico só perde espaço sobrando, a caixa não muda. O `save()` e o `SerializerNormalizado`
  (antes da validação) aplicam o mesmo mapa. Campo de texto novo entra no mapa.
- **Type hints em todo método** — `mypy` roda em modo `strict`.
- **Todo `transaction.atomic()` declara o banco:** `atomic(using=router.db_for_write(Modelo))`.
  Com um banco por testador (ADR 08), um `atomic()` puro abre a transação no `default`
  enquanto as gravações vão para o banco do testador, e o rollback deixa de valer em
  silêncio. Pelo mesmo motivo, `RunPython` usa `.using(schema_editor.connection.alias)`.
- `migrations/` e `.venv/` estão fora do ruff e do mypy.

### Frontend

- `tsconfig.app.json` tem **`erasableSyntaxOnly: true`**: `enum` do TypeScript **não compila**. Use
  `as const` + union types para os domínios.
- **Tailwind v3** — o ADR 05 trava nessa versão de propósito; não migrar para a v4.
- Os tipos em `src/types/` espelham o contrato do DRF.
- **A sessão vale por aba** (`src/sessao.ts`). Uma marca em `sessionStorage` diz que o
  login foi feito nesta aba: sobrevive ao F5 e morre com a aba. No boot, um cookie que
  ainda abre sessão sem essa marca é encerrado no servidor (`DELETE /api/sessao/`) e a
  aba vai ao login. Assim ninguém entra na conta do último profissional do computador.
  Qualquer 401/403 numa consulta ou gravação volta ao login pelos caches do `main.tsx`.
  Não guarde a sessão em `localStorage`, que sobrevive à aba. No backend,
  `SESSION_EXPIRE_AT_BROWSER_CLOSE` cobre o `/admin/`, que divide o mesmo cookie: abrir
  o sistema numa aba nova também encerra o admin aberto naquele navegador.
- **Versão de testes:** o botão flutuante de feedback (`componentes/BotaoFeedback.tsx`) só
  existe quando `VITE_ENABLE_FEEDBACK === "true"`. O valor é `false` em `.env.development`
  e `true` em `.env.production`, que vale para o `npm run build`. Para vê-lo no dev, crie
  `frontend/.env.development.local` (fora do git) com `VITE_ENABLE_FEEDBACK=true` e
  reinicie o Vite. O painel lateral mostra `sessao.banco` quando ele vem preenchido.

### Formulários gerados pelo backend

Dois formulários não são escritos em TypeScript: a ANS (`vigilancia/ans.py`) e as fichas
multidisciplinares (`vigilancia/multidisciplinar.py`). O desenho de cada campo é publicado por
`GET /api/ans/estrutura/` e `GET /api/multidisciplinar/estrutura/`, e a tela desenha o controle
conforme o `tipo` de cada campo.

O motivo é o mesmo nos dois casos: o módulo que descreve a ficha é o que **calcula** sobre ela
(o GIF, a renda per capita). Mantida à mão dos dois lados, a lista divergiria em silêncio — um
campo acrescentado no backend simplesmente deixaria de ser perguntado na tela.
Acrescentar um campo lá o faz aparecer aqui sem tocar em TypeScript.

### Filtros da API

Todo filtro de lista passa por `vigilancia/filtros.py::FiltrosEstritos`. O
`DjangoFilterBackend` padrão **ignora em silêncio** parâmetro que não reconhece e devolve a
lista inteira com HTTP 200 — o pior tipo de falha num sistema clínico, porque a resposta
errada tem a aparência da certa. O backend estrito transforma isso em 400, listando os
filtros aceitos.

Consequência prática: ao consumir um filtro novo no frontend, **declare-o em
`filterset_fields`** do ViewSet, senão a chamada passa a falhar de imediato — que é
exatamente o comportamento desejado.

### Contrato da API (base para os tipos da Tarefa 4.1)

Medido na Tarefa 2.1 com dados reais, não presumido:

- **UUID** → string (`"39276951-4a7c-4278-80ff-529534bd2b11"`).
- **`DateField`** → `"YYYY-MM-DD"`. **`DateTimeField`** → ISO 8601 já com o offset `-03:00`
  de São Paulo.
- **`DecimalField`** (`peso_atual`) → **string** `"62.50"`, não number. É o padrão do DRF para
  não perder precisão em ponto flutuante; no TypeScript tipe como `string`.
- **`JSONField`** → objeto aninhado com os tipos preservados (int continua int).
- Propriedades calculadas (`idade`, `esta_ativo`, `libera_dispensacao`,
  `usa_medicamento_teratogenico`) chegam prontas do backend. **O frontend nunca recalcula
  regra clínica.**
- Armadilha: `serializer.data` devolve objetos `UUID` do Python nas FKs; quem os converte em
  string é o `JSONRenderer`. Em task do Celery ou comando de manage use
  `JSONRenderer().render(...)` — `json.dumps(serializer.data)` estoura `TypeError`.

### Configuração

- `settings.py` lê tudo de variável de ambiente, com `backend/.env` carregado via `python-dotenv`.
  Os padrões do código já são os valores de desenvolvimento local; o `docker-compose.yml` injeta os
  valores de container.
- **`TIME_ZONE = "America/Sao_Paulo"`** é crítico: a janela de 28 dias da PQT e os alertas de falta
  são calculados em data local. Rodar em UTC deslocaria o vencimento das doses.
- **`BANCOS_TESTE`** (homologação, ADR 08): `amanda,leo,monique` cria um alias por testador
  (`vigia_db_<nome>`). Vazio no dev local, e aí só existe o `default`. O banco da vez vem de
  `vigilancia/bancos.py` (`banco_atual()`, `usando_banco(alias)`), e o
  `vigilancia/routers.py` desvia as consultas. Código fora de requisição escolhe o banco com
  `usando_banco`.
- **Na requisição, quem define o banco é o `vigilancia/middleware.py`**, logo depois da
  autenticação. Uma conta sem banco recebe 403 (`codigo: "sem_banco_de_teste"`), e o
  `POST /api/sessao/` recusa o login dela. O `GET /api/sessao/` devolve `banco`: o nome do
  banco na homologação, `null` fora dela.
- **Logs físicos em `backend/logs/`** (fora do git):
  - `erros_backend.log` recebe todo ERROR do processo web, inclusive os 500 com traceback;
  - `erros_frontend.log` recebe o que chega em `/api/logs/frontend/`.
  O console (o `docker compose logs`) mostra de WARNING para cima, com ou sem `DEBUG`.
- **Trilha de auditoria** (`vigilancia/signals.py`):
  - criar, alterar ou apagar `Pessoa`, `RegistroDose` ou `AvaliacaoNeurologica` grava um
    `RegistroAuditoria` no `default`, com a conta, o banco e um retrato dos campos;
  - só ação de usuário (comando e task não entram) e só depois do commit do banco do
    testador;
  - para auditar outro modelo, acrescente-o a `MODELOS_AUDITADOS`.
- **`FeedbackTeste` e `RegistroAuditoria` só existem no `default`.** São tabelas da
  homologação, fora do dicionário de dados, e o router as cria só lá. São lidas no admin,
  o painel do desenvolvedor: o feedback é só leitura, com `resolvido` editável na lista, e
  a auditoria é só leitura.
- **Com `DJANGO_DEBUG=0` (homologação):**
  - o backend recusa a `SECRET_KEY` de desenvolvimento;
  - liga o WhiteNoise, que serve os estáticos do `collectstatic` feito no build da imagem;
  - confia no `X-Forwarded-Proto` do nginx;
  - marca os cookies como `Secure` (desligável com `DJANGO_COOKIES_SEGUROS=0` para testar em
    http).
  `CSRF_TRUSTED_ORIGINS` tem variável própria. O modelo do `.env` do servidor é
  `.env.homologacao.example`, na raiz.
- **O pytest usa `core/settings_testes.py`:** o projeto mais um banco `amanda` fixo para os
  testes de roteamento, que só é criado quando um teste pede
  `django_db(databases=[..., "amanda"])`. Lá `BANCOS_TESTE` fica vazio mesmo que o `.env`
  local o preencha.

---

## Regras clínicas invioláveis

Estas não podem ser simplificadas, adiadas nem "otimizadas" em nenhuma sessão.

1. **Bloqueio da farmácia (o requisito mais crítico do sistema).** Mulher com menos de 55 anos em
   uso de medicamento teratogênico (reação Tipo 2 / talidomida) **não recebe a dispensação** sem
   que a enfermagem tenha validado no mês corrente: Beta hCG **negativo** *e* aplicação do
   anticoncepcional injetável. Existe um desvio físico real no ambulatório em que o paciente sai do
   médico direto para a farmácia, pulando a enfermagem — o software existe para fechar essa porta.
   A decisão vive em `vigilancia/farmacia.py::avaliar_dispensacao`, e a **recusa acontece no**
   **`perform_create` de `RegistroDoseViewSet`** — não na tela. Bloquear só no frontend seria
   encenação: uma requisição direta à API entregaria a cartela do mesmo jeito, e o desvio
   físico teria apenas mudado de lugar. A tela sinaliza e explica; o backend impede.
2. **Ciclo de 28 dias.** Retorno obrigatório a cada 28 dias para a PQT (6 doses PB, 12 doses
   MB), com dose supervisionada na clínica e o restante domiciliar. Limiares de cor definidos
   com a equipe: **amarelo a partir do dia 21** (retorno se aproximando — é a janela para
   busca ativa) e **vermelho a partir do dia 29** (faltou), sem tolerância. Vivem em
   `vigilancia/tasks.py` como `DIAS_ALERTA_AMARELO` e `DIAS_ALERTA_VERMELHO`, e
   `classificar_retorno` é a **única** fonte dessa decisão: o dashboard da Tarefa 4.2 chama a
   mesma função em vez de reimplementar a regra.
3. **Caso "Descartado" continua no banco.** Encerra a jornada clínica, mas o registro
   permanece para estatística de produtividade — sem virar paciente ativo. A transição vive em
   `vigilancia/regras.py::aplicar_desfecho_triagem` e **nunca retrocede** quem já avançou: um
   paciente em PQT que recebe uma triagem descartada continua `EM_TRATAMENTO`. Rebaixá-lo o
   tiraria do motor de alertas e o mandaria para o abandono silencioso.
4. **Contato com teste rápido reagente entra em monitoramento preventivo.** Só vira paciente ativo
   se apresentar **sintoma clínico** — o teste reagente sozinho não converte.
5. **A situação da pessoa é derivada, nunca digitada.**
   `regras.py::confirmacao_que_define_a_situacao` escolhe qual ficha SINAN manda: **tratamento
   em curso sempre vence**; entre fichas encerradas, vale a de alta mais recente, com
   desempate por `criado_em`. Notificar abre `EM_TRATAMENTO`; a alta leva a `POS_ALTA` (cura),
   `DESCARTADO` (erro de diagnóstico), `ABANDONO`, `OBITO` ou `TRANSFERIDO`.
   Ordenar por UUID **não** serve de desempate — não é cronológico, e a ficha antiga vence por
   acaso, deixando um paciente em recidiva marcado como pós-alta.
5. **Reação vs. recidiva.** Sintomas até 5 anos após a alta = Tratamento de Reação. Depois de
   5 anos = Recidiva, que gera **nova notificação SINAN**.
   Derivada em `regras.py::classificar_reacao` e gravada no `save()` de `ReacaoHansenica`;
   `classificacao` é `read_only` na API. A conversão do contato vive em
   `aplicar_resultado_teste_rapido` (reagente → `MONITORAMENTO`) e
   `converter_contato_com_sintomas` (sintoma → `SUSPEITO`). Reagente **nunca** vira paciente.
   Contato novo é cadastrado pela Vigilância (`POST /api/contatos/cadastrar/`), nunca pela
   recepção: nasce `CONTATO` (em vigilância, não suspeito), com o vínculo na mesma transação.
   `CONTATO` fica fora de `STATUS_ABERTOS_A_TRIAGEM` — descartar no balcão não o tira da árvore.
6. **GIF é calculado, nunca digitado.** O Grau de Incapacidade Física (0, 1 ou 2) sai
   matematicamente da Avaliação Neurológica Simplificada, e `grau_incapacidade_maior` é o maior
   valor entre olhos, mãos e pés.

---

## Protocolo clínico confirmado com a equipe

**O formulário é o oficial do MS, descrito em `.context/05-ANS.md`.** Face (nariz e olhos),
membros superiores, membros inferiores e resultados, sempre com Direito e Esquerdo lado a lado.

**Cálculo do GIF.** Cada **lado** recebe 0, 1 ou 2; o segmento fica com o pior dos dois lados,
`grau_incapacidade_maior` é o maior entre os três segmentos e `soma_graus_incapacidade` é
a+b+c+d+e+f (nula se algum lado não foi avaliado). Tudo **calculado e somente leitura** — o
profissional marca os achados, nunca o grau.

| Segmento | Grau 1 | Grau 2 |
|---|---|---|
| Olhos | diminuição da sensibilidade da córnea ou da força das pálpebras | triquíase, ectrópio, opacidade corneana, **fenda > 0 mm** (lagoftalmo — não há marcação própria), acuidade < 0,1 |
| Mãos | força < 5 em alguma ação, ou algum ponto que **não sente o violeta (2 g)** | mão caída, atrofia, garra (móvel/rígida), reabsorção; lesão trófica/traumática **só se aquela mão tiver algum ponto que não sente o 2 g** |
| Pés | idem, plantar | pé caído, atrofia, garra, reabsorção; lesão com a mesma regra da mão |

Força só na escala 0–5 (a F/D/P do papel não é oferecida). A palpação (E/D/C combináveis,
nenhuma = N) e o nariz são registro clínico e não entram no grau.

**Onde isso vive.** `vigilancia/ans.py` define a estrutura dos quatro mapas JSONB, os rótulos
**e** calcula o GIF. Os graus são derivados no `save()` de `AvaliacaoNeurologica` e são
`read_only` no serializer — a API recusa um grau enviado pelo cliente e regrava o calculado.
O formulário do frontend é montado a partir de `GET /api/ans/estrutura/` (`ans.estrutura()`),
servido pelo mesmo módulo: tela e cálculo não podem divergir porque não são duas listas.
O profissional logado é gravado como `profissional_responsavel` (a assinatura da ficha).

**Resultados evolutivos.** A aba abre com a tabela de resultados (uma linha por ANS, colunas
a–f, maior e soma). A seta de evolução da soma vem de `ans.comparar_soma` via
`evolucao_soma` no serializer; o ViewSet anota a soma da ANS anterior com um `Subquery`
(uma consulta só). Soma nula de um dos lados → sem comparação. Os critérios oficiais dos
graus 0–2 (`CRITERIOS_GIF`/`NOTAS_GIF`) são publicados pela estrutura e exibidos como
consulta; nunca decidem o grau.

**Monofilamentos (Semmes-Weinstein):** verde 0,05 g · azul 0,2 g · violeta 2 g · vermelho
4 g (preenchem com a cor) · laranja 10 g (X vermelho) · rosa 300 g (círculo vermelho vazio) ·
preto (não sentiu 300 g). Ponto `null` = não testado.

**Malha do formulário oficial** (`.context/images/`): **7 pontos por mão** — polpa do polegar,
base e polpa do indicador (mediano), hipotênar, base e polpa do dedo mínimo (ulnar) e o dorsal
radial fora da palma — e **10 por pé** — polpas do hálux, 3º e 5º dedos, cabeças do 1º, 3º e 5º
metatarsos, médio-pé medial e lateral, calcanhar (tibial) e o dorsal fibular fora da planta.
`PONTOS_MAO`/`PONTOS_PE` em `ans.py` guardam a posição (x, y de 0 a 1) sobre o desenho do lado
direito, no viewBox 100×120 de `componentes/ans/MapaSensitivo.tsx`; o esquerdo é o espelho.
Mexer no contorno de um lado exige conferir as coordenadas do outro.

---

## Pendências a confirmar com o usuário

Anotadas para não serem inventadas. Perguntar quando a tarefa correspondente chegar.

| Pendência | Onde importa |
|---|---|
| Esquema terapêutico: PQT-U (esquema único atual) ou PQT clássico PB/MB, e a lista de tipos de cartela. `tasks.DOSES_PREVISTAS` conta PQT-U como 6 doses mesmo no MB, que dura 12 — por isso a simulação só usa PQT-U em PB | Tarefas 1.4 e 4.6, motor de alertas |
| Validade da validação de planejamento familiar — adotei **mês-calendário** (`mes_referencia` normalizado para o dia 1). As datas do exame e da aplicação ficam gravadas, então migrar para 30 dias corridos é só trocar a consulta | Tarefa 4.6 |
| Contato só pode ser diagnosticado após 12 meses de monitoramento? Levantado pelo usuário; **hoje não há bloqueio** — sintoma leva a `SUSPEITO` a qualquer momento. Confirmar com a equipe antes de travar a ficha SINAN | árvore de contatos |
