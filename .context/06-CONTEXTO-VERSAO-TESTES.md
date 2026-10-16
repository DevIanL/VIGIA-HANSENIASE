# Contextualização da Versão de Testes e Homologação (VigiaHanseníase)

## 1. Visão Geral e Filosofia do Ambiente
O sistema **VigiaHanseníase** está saindo do ambiente de desenvolvimento local (`localhost`) para um
ambiente de **Homologação/Testes na Nuvem**. O sistema já foi apresentado em vídeo à equipe de
epidemiologia: **Amanda, Leo e Monique**. Este ambiente permite que cada um deles use o sistema por
conta própria, percorra a jornada clínica inteira (recepção → médico → enfermagem → farmácia →
pós-alta) e devolva feedback. A integridade do ambiente local fica preservada e os testes de um
integrante não interferem nos dos outros.

---

## 2. Conceitos de Infraestrutura na Nuvem

### 2.1 Servidor VPS (Virtual Private Server)
É uma instância Linux (Ubuntu Server) com IP público dedicado, que roda 24/7 na nuvem. Ela hospeda
todos os containers do projeto via Docker Compose: Frontend, Backend Django, PostgreSQL, Redis e
Celery. O compose de homologação é um arquivo próprio (`docker-compose.homologacao.yml`). O
`docker-compose.yml` continua sendo o do desenvolvimento (ADR 07).

### 2.2 Domínio, Subdomínios e DNS
* **Domínio Raiz (`nodebahia.com.br`):** a "placa de endereço" amigável na internet.
* **Subdomínio de Testes (`teste.nodebahia.com.br`):** um registro do tipo `A` no DNS aponta o
  subdomínio para o IP da VPS. É a porta de entrada única, via HTTPS, para toda a equipe.

### 2.3 Proxy Reverso e Gerenciadores de Tráfego
A VPS já hospeda outros projetos atrás de um **Traefik**, que atua como "recepcionista"
nas portas `80` e `443`. A versão de testes se registra nesse Traefik, e ele:
* garante a criptografia com o certificado do Let's Encrypt, emitido e renovado sozinho;
* redireciona a porta `80` para a `443`;
* encaminha o tráfego de `teste.nodebahia.com.br` ao container da interface, pela rede Docker
  compartilhada `edge`.

Dentro desse container, um Nginx entrega o React já compilado e repassa `/api/`, `/admin/` e
`/static/` ao backend (gunicorn).

---

## 3. Conceito de Isolamento de Usuários (Multi-Tenancy)
O sistema usa **Multi-Tenancy em nível de Banco de Dados** com **Ponto de Entrada Único**, para não
precisar distribuir um link diferente para cada testador:
* Todos acessam a mesma URL (`teste.nodebahia.com.br`) e veem a mesma tela de login.
* **Cada testador tem o próprio banco PostgreSQL**, fisicamente separado: `vigia_db_amanda`,
  `vigia_db_leo` e `vigia_db_monique`. O sistema identifica a conta autenticada e direciona
  silenciosamente as consultas para o banco dela. A conta `amanda` usa o banco `amanda`.
* A separação é **por testador, e não por perfil clínico**. A jornada do paciente atravessa vários
  perfis no mesmo prontuário: o bloqueio da farmácia, por exemplo, depende da validação feita pela
  enfermagem *no mesmo paciente*. Com um banco por perfil, o paciente criado pelo médico não
  existiria no banco da farmácia e essa regra não teria como ser testada.
* **Resultado:** se Amanda altera o status do tratamento de um paciente fictício, o teste de Leo
  não é afetado, porque ele navega no próprio banco.
* Cada banco começa com a **coorte simulada** (`popular_simulacao`) e mantém o que o testador
  registrar entre um deploy e outro. Para zerar um banco, há um comando explícito.

---

## 4. Filosofia de Observabilidade e Feedback Contextual
A coleta de feedback e a detecção de bugs acontecem sem atrito:
* **Botão de Feedback Flutuante:** fica embutido na interface React e só existe no ambiente de
  testes. O testador escolhe o tipo (Erro, Sugestão ou Dúvida) e escreve o relato. O sistema anexa
  a rota exata da tela, o usuário e o banco.
* **Exceção do Roteamento de Banco:** os dados de saúde ficam isolados nos bancos dos testadores.
  Os feedbacks e os registros de auditoria vão sempre para o banco central (`default`). Assim o
  desenvolvedor tem um painel unificado, no admin do Django.
* **Logs e Auditoria:** registram em arquivo:
  * os erros do servidor (Python/Django);
  * as exceções não tratadas do cliente (React);
  * a trilha de ações dos usuários (quem criou, alterou ou apagou registros).
