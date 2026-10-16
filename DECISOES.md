# Architecture Decision Records (ADR) - Sistema VigiaHanseníase

## ADR 01: Escolha do Framework Backend (Python + Django + DRF)
- **Status:** Aprovado
- **Contexto:** Necessidade de um backend altamente seguro, estruturado e com forte suporte a tipagem para mitigar alucinações da IA durante o desenvolvimento assistido[cite: 9].
- **Decisão:** Utilizar Python 3.12+ com Django e Django REST Framework (DRF)[cite: 9].
- **Consequência:** Aproveitamento de um framework opinativo (estruturas rígidas de models/views) e segurança OWASP nativa[cite: 9].

## ADR 02: Armazenamento Dinâmico com JSONB no PostgreSQL
- **Status:** Contextualizado no Minimundo
- **Contexto:** O sistema lida com mapeamento corporal complexo (lesões), avaliações neurológicas detalhadas (monofilamentos, força motora e palpação de nervos) e laudos laboratoriais variados[cite: 6, 8].
- **Decisão:** Utilizar campos do tipo `JSONB` no PostgreSQL para guardar estruturas aninhadas e flexíveis de exames[cite: 8, 9].
- **Consequência:** Flexibilidade no front-end para renderizar interfaces visuais sem inflar o banco relacional com tabelas hiperfragmentadas[cite: 8, 9].

## ADR 03: Escopo Interno e Descarte de Integrações Governamentais Diretas
- **Status:** Aprovado
- **Contexto:** O projeto visa focar estritamente na otimização da gestão do ambulatório de especialidade centralizado, evitando a complexidade burocrática de integrações externas em tempo real com SUS/SINAN[cite: 6].
- **Decisão:** Espelhar as fichas do SINAN de forma interna (banco próprio) e focar na usabilidade da equipe multidisciplinar local[cite: 6].
- **Consequência:** Arquitetura enxuta, desacoplada e focada puramente na eficiência do fluxo físico e assistencial do ambulatório[cite: 6].

## ADR 04: Motor de Alertas Assíncronos com Celery e Redis
- **Status:** Aprovado
- **Contexto:** O ciclo de tratamento exige retornos de 28 dias e busca ativa rigorosa de pacientes faltosos e contatos preventivos[cite: 6].
- **Decisão:** Integrar o Celery com Redis para processar tarefas em background (como checagem de atrasos de doses e envio de alertas)[cite: 9].
- **Consequência:** A interface web permanece rápida e sem travamentos, enquanto o sistema monitora proativamente os riscos de abandono[cite: 6, 9].

## ADR 05: Interface Web (React + TypeScript + Tailwind)
- **Status:** Aprovado
- **Contexto:** Precisamos de uma interface ágil para rodar mapas corporais (canvas) e formulários extensos sem recarregar a página, além de evitar alucinações visuais da IA[cite: 13].
- **Decisão:** React (SPA) tipado estritamente com TypeScript e estilizado com Tailwind CSS v3[cite: 13].
- **Consequência:** Tipagem garante que o front-end obedeça ao contrato de dados do Django. Uso da v3 do Tailwind evita falhas de compilação em código gerado por LLMs[cite: 13].
## ADR 06: Entidades complementares para as Fases 4 e 5
- **Status:** Aprovado
- **Contexto:** O dicionário de dados define 11 tabelas, mas as Tarefas 4.5, 4.6 e 4.7 exigem dados que nenhuma delas armazena. O caso grave é o bloqueio da farmácia (Tarefa 4.6): sem um registro consultável da validação mensal da enfermagem, a regra de segurança central do sistema não tem onde ler seu estado, e o desvio físico que o software existe para corrigir continuaria acontecendo dentro dele.
- **Decisão:** Acrescentar quatro entidades e complementar três já existentes, preservando o dicionário original como base:
  - `Validacao_Planejamento_Familiar` — Beta hCG e anticoncepcional por mês de competência; é o que destrava a dispensação.
  - `Reacao_Hansenica` — reações Tipo 1 e 2, distinção entre Tratamento de Reação (< 5 anos) e Recidiva (> 5 anos), e a medicação teratogênica que aciona o bloqueio.
  - `Acompanhamento_Pos_Alta` — controle quinquenal, anos 1 a 5, para detecção de falência terapêutica.
  - `Atendimento_Multidisciplinar` — abas de Serviço Social, Fisioterapia e Psicologia, com o conteúdo variável em JSONB.
  - `Confirmacao_diagnostico` ganha `data_alta` e `tipo_alta`: sem eles não há como iniciar o relógio de 5 anos nem separar tratamento ativo de encerrado.
  - `Registro_Doses` ganha `dose_supervisionada_tomada` e `doses_domiciliares_entregues`, a divisão que o minimundo descreve e o dicionário não previa.
  - `Lesoes` ganha cor, prurido, perda de pelos e as três sensibilidades em colunas próprias, em vez de texto livre.
- **Consequência:** O banco passa de 11 para 15 tabelas. Em troca, as regras clínicas das Fases 4 e 5 tornam-se implementáveis e consultáveis, e os dados do body map e do Serviço Social viram estatística epidemiológica em vez de prosa.

## ADR 07: Ambiente de desenvolvimento com dois modos de execução no Docker
- **Status:** Aprovado
- **Contexto:** A decisão D3 previa Postgres e Redis em container com Django e Vite rodando no host, pelo ciclo de feedback mais rápido. O `docker-compose.yml`, porém, declarava também `backend`, `celery-worker`, `celery-beat` e `frontend` — serviços que nunca chegaram a ser exercitados e que, quando testados, não subiam: o proxy do Vite estava fixo em `localhost:8000` (dentro do container, o próprio frontend) e o backend não aplicava migrações antes de servir.
- **Decisão:** Manter os dois modos, corrigindo o modo completo. `docker compose up` sobe a aplicação inteira; `docker compose up -d db redis` continua sendo o modo recomendado para desenvolver. O alvo do proxy do Vite passa a vir de `VITE_API_PROXY_TARGET`, com `http://localhost:8000` como padrão — quem roda no host não configura nada. As migrações ficam em `backend/entrypoint.sh`, guardadas por `RUN_MIGRATIONS=1`, definido só no serviço `backend` para que worker e beat não disputem a tabela de controle do Django.
- **Consequência:** Uma máquina nova sobe o sistema inteiro com um comando, sem venv nem Node instalados. O superusuário continua sendo passo manual (`docker compose exec backend python manage.py createsuperuser`): nenhuma credencial é versionada. O escopo é desenvolvimento — imagem de produção (gunicorn, build estático, `DEBUG=0`) fica para um ADR próprio.

## ADR 08: Ambiente de homologação com um banco por testador
- **Status:** Aprovado
- **Contexto:**
  - A equipe de epidemiologia (Amanda, Leo e Monique) vai testar o sistema sozinha, em `https://teste.nodebahia.com.br`.
  - Cada um precisa testar sem interferir nos outros.
  - A primeira versão da especificação separava os bancos por perfil clínico: médico, enfermagem e farmácia. Assim, o paciente criado pelo médico não existiria no banco da farmácia, e o bloqueio da farmácia não teria como ser testado, porque depende da validação da enfermagem *no mesmo paciente*.
  - Além disso, o backend não restringe nada por perfil: os grupos são apenas rótulo na tela.
  - O ADR 07 deixou a imagem de produção para um ADR próprio.
- **Decisão:**
  - **Um banco Postgres por testador**, no mesmo servidor.
    - `BANCOS_TESTE=amanda,leo,monique` cria os aliases `amanda`, `leo` e `monique` (`vigia_db_<nome>`).
    - A conta cujo username é igual a um alias usa aquele banco. O superusuário usa o `default`.
    - Qualquer outra conta recebe 403 e tem o login recusado, em vez de cair no `default` em silêncio.
    - Com `BANCOS_TESTE` vazio, o desenvolvimento local continua com um banco só.
  - **Roteamento invisível ao domínio.**
    - O `TenantMiddleware` guarda o banco da requisição num `ContextVar`. É um `ContextVar`, e não um `threading.local`, porque aninha corretamente dentro de `usando_banco()`.
    - O `TenantRouter` desvia as consultas.
    - Os models clínicos não ganham coluna de tenant.
    - O frontend não escolhe banco.
  - **Tabelas centrais no `default`.**
    - Os apps `auth`, `contenttypes`, `sessions` e `admin`, mais `FeedbackTeste` e `RegistroAuditoria`, ficam sempre no `default`.
    - Os dois modelos novos só existem lá. Os demais são migrados em todos os bancos.
  - **Espelho de usuários.**
    - Três fichas guardam `profissional_responsavel` como FK com constraint para `auth_user`, e o Postgres não tem FK entre bancos.
    - Cada usuário do `default` é copiado, com o mesmo id e senha inutilizável, para cada banco de teste.
    - A alternativa `db_constraint=False` alteraria os models.
  - **Código fora de requisição declara o banco.**
    - Todo `transaction.atomic()` usa `using=`.
    - O Celery e os comandos usam `usando_banco()`.
    - Os `RunPython` usam o banco do `schema_editor`.
  - **A coorte é populada uma vez.**
    - O deploy só popula banco vazio (`popular_simulacao --se-vazio`).
    - Zerar é comando explícito.
  - **Exceção à D6.** O roteamento ganha testes automáticos, porque o vazamento de dados entre testadores seria uma falha silenciosa: a tela parece certa e mostra o banco errado.
  - **Imagem de produção.**
    - O backend roda com gunicorn e WhiteNoise.
    - O frontend é compilado e entregue por `nginx:alpine`, que também faz o proxy de `/api/`.
    - O TLS termina no Traefik que já roda na VPS e serve outros projetos (rede `edge`, certresolver `le`). A versão de testes se registra nele por labels (`deploy/docker-compose.traefik.yml`), em vez de instalar nginx e certbot no host, que disputariam as portas 80 e 443 com ele.
    - Tudo fica num `docker-compose.homologacao.yml` próprio, que não publica as portas do Postgres e do Redis. O `docker-compose.yml` continua sendo o de desenvolvimento.
- **Consequência:**
  - Cada testador percorre a jornada inteira no próprio banco, e um deploy novo não apaga o que eles registraram.
  - Feedback e auditoria convergem para um painel único (admin do Django).
  - Cada testador novo exige três passos: o nome em `BANCOS_TESTE`, uma conta com o mesmo username e um restart. O `preparar_bancos`, chamado pelo `entrypoint.sh`, cria e migra o banco que faltar.
  - Fica a disciplina de nunca abrir transação nem rodar consulta fora de requisição sem declarar o banco.
