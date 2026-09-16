# Plano de Implementação MVP (Spec-Driven Development) - VigiaHanseníase

Este documento guia a construção do software. A Inteligência Artificial deve implementar **apenas uma tarefa por vez**, lendo estritamente os arquivos da pasta `.context/` e o `DECISOES.md` antes de gerar o código.

---

## FASE 1: Fundação do Banco de Dados (Django Models)
> **Objetivo:** Traduzir o Dicionário de Dados em código Python fortemente tipado[cite: 13].

- [x] **Tarefa 1.1: Entidades Base**
  - **Ação:** Criar os models `Unidade_Saude` e `Pessoa` no arquivo `models.py`[cite: 11, 13].
  - **Requisito:** A chave primária deve ser UUID ou BIGSERIAL. `Pessoa` deve ter uma Foreign Key (FK) obrigatória para `Unidade_Saude`[cite: 11, 13].
  - **Verificação:** Executar `ruff check .` e `mypy .`. O comando `python manage.py makemigrations` não deve apontar erros.

- [x] **Tarefa 1.2: Triagem e Avaliação Clínica**
  - **Ação:** Criar os models `Atendimento_Triagem`, `Avaliacao_Clinica` e `Lesoes`[cite: 11, 13].
  - **Requisito:** `Lesoes` deve ter ligação (FK) com `Avaliacao_Clinica`. As outras devem apontar para `Pessoa`[cite: 11, 13].
  - **Verificação:** Rodar migrações. Confirmar se a deleção em cascata (on_delete) foi configurada de forma segura para não apagar o paciente por engano.

- [x] **Tarefa 1.3: Estruturas Complexas (JSONB)**
  - **Ação:** Criar o model `Avaliacao_Neurologica` e `Investigacao_Laboratorial`[cite: 11, 13].
  - **Requisito:** Utilizar o campo `JSONField` nativo do Django (que traduz para JSONB no PostgreSQL) para os atributos `mapa_rosto_olhos`, `mapa_palpacao_nervos`, `mapa_forca_motora`, `mapa_sensibilidade_monofilamentos` e `dados_laudo`[cite: 11, 12, 13].
  - **Verificação:** Linter deve validar uso do `models.JSONField`.

- [x] **Tarefa 1.4: Tratamento e Contatos (Relacionamentos Especiais)**
  - **Ação:** Criar `Confirmacao_diagnostico`, `Registro_Doses`, `Monitoramento_Contato` e a tabela associativa `Possui_Contato`[cite: 11, 13].
  - **Requisito:** Atenção extrema ao auto-relacionamento (N:M) na tabela associativa `Possui_Contato` referenciando `Pessoa` (Paciente Índice e Contato)[cite: 11, 13].
  - **Verificação:** Rodar `python manage.py migrate`. Todas as 11 tabelas principais devem refletir a estrutura do banco.

- [x] **Tarefa 1.5: Entidades Complementares (ADR 06)** *(acrescentada durante a execucao)*
  - **Acao:** Criar `Validacao_Planejamento_Familiar`, `Reacao_Hansenica`, `Acompanhamento_Pos_Alta` e `Atendimento_Multidisciplinar`; acrescentar `data_alta`/`tipo_alta` em `Confirmacao_diagnostico`, a divisao supervisionada/domiciliar em `Registro_Doses` e as caracteristicas estruturadas em `Lesoes`.
  - **Motivo:** As Tarefas 4.5, 4.6 e 4.7 exigem dados que as 11 tabelas do dicionario nao armazenam. Sem a validacao mensal da enfermagem, o bloqueio da farmacia nao tem estado para consultar.
  - **Verificacao:** Rodar `migrate` e conferir as 15 tabelas. Simular a decisao da farmacia para mulher em idade fertil em uso de talidomida, com e sem validacao no mes.

---

## FASE 2: A Camada de API (Django REST Framework)
> **Objetivo:** Expor os dados com segurança para o frontend consumir.

- [x] **Tarefa 2.1: Serializers Básicos**
  - **Ação:** Criar `serializers.py` para as entidades da Fase 1, usando `ModelSerializer`[cite: 12].
  - **Verificação:** Testar tipagem para garantir que UUIDs e Datas estão sendo formatados corretamente.

- [x] **Tarefa 2.2: Views e Roteamento (URLs)**
  - **Ação:** Implementar as `ModelViewSet` no arquivo `views.py` e registrá-las no `urls.py` do app[cite: 12].
  - **Verificação:** Acessar `http://localhost:8000/api/pessoas/` no navegador e visualizar a interface navegável do DRF.

---

## FASE 3: A Máquina de Alertas (Celery + Redis)
> **Objetivo:** Construir os fluxos automatizados em background[cite: 12].

- [x] **Tarefa 3.1: Alerta de Atraso de PQT (Fase 3 do Minimundo)**
  - **Ação:** Criar uma *task* no arquivo `tasks.py` (`@shared_task`) que busque `Registro_Doses` atrasados (mais de 28 dias sem retorno)[cite: 9, 13].
  - **Verificação:** Executar o *worker* do Celery via Docker e verificar o painel de logs.

---

## FASE 4: Frontend (React + TypeScript + Tailwind)
> **Objetivo:** Criar as telas que espelham o fluxo físico do ambulatório, bloqueando falhas geográficas[cite: 10, 13].

- [x] **Tarefa 4.1: Tipagem Base (O Contrato Visual)**
  - **Ação:** Criar os arquivos `.ts` na pasta `src/types/` declarando as interfaces `IPessoa`, `ITriagem`, etc., idênticas ao backend[cite: 12].
  - **Verificação:** O TypeScript não deve reportar erros de tipagem cruzada.

- [x] **Tarefa 4.2: Tela - Dashboard de Alertas e Gestão de Filas**
  - **Ação:** Desenvolver a tela principal da equipe com indicadores visuais por cores (Amarelo para proximidade de exames/retornos; Vermelho para faltas e risco de abandono)[cite: 15].
  - **Verificação:** O dashboard deve listar os pacientes ordenados por criticidade de atendimento[cite: 15].

- [x] **Tarefa 4.3: Tela - Recepção, Acolhimento e Triagem (Porta Aberta)**
  - **Ação:** Criar formulário CRUD de entrada (Cadastro Base SINAN e territorialização com vínculo à UBS/ACS)[cite: 9, 15].
  - **Verificação:** Registrar um caso "Descartado" e certificar-se de que ele continua gravado apenas para estatísticas de produtividade, sem virar paciente ativo[cite: 9, 15].

- [x] **Tarefa 4.4: Tela - Prontuário Clínico & Evolução SOAP (O Coração do Atendimento)**
  - **Ação:** Desenvolver o módulo médico/enfermagem contendo:
    1. *Body Map Interativo:* Canvas visual para marcar lesões (cor, prurido, perda de pelos e testes de sensibilidade térmica/dolorosa/tátil)[cite: 9, 15].
    2. *Avaliação Neurológica Simplificada (ANS):* Registro de nervos e cálculo automático do Grau de Incapacidade Física (GIF 0, 1 ou 2)[cite: 9].
    3. *Confirmação de Diagnóstico:* Ficha SINAN (Formas Clínicas e Classificação PB/MB)[cite: 9].
  - **Verificação:** Salvar um prontuário completo e verificar se os dados de lesões e nervos foram persistidos em JSONB[cite: 9, 11].

- [x] **Tarefa 4.5: Tela - Abas Multidisciplinares (Visão 360°)**
  - **Ação:** Criar as abas de encaminhamento interno para preenchimento por perfil:
    - *Serviço Social:* Coleta de renda per capita, NIS, CadÚnico e Bolsa Família[cite: 15].
    - *Fisioterapia:* Reabilitação e prevenção de incapacidades[cite: 15].
  - **Verificação:** Garantir que o preenchimento ocorra dentro do prontuário unificado do mesmo paciente[cite: 15].

- [ ] **Tarefa 4.6: Tela - Farmácia e Dispensação Protegida (Contenção da Falha Física)**
  - **Ação:** Desenvolver a interface da farmácia para a entrega mensal da Poliquimioterapia (PQT) e controle de doses supervisionadas vs. domiciliares[cite: 9, 10].
  - **Requisito Crítico (Bloqueio de Planejamento Familiar):** Se a paciente for mulher em idade fértil (< 55 anos) em uso de medicamentos teratogênicos (Reações Tipo 2), a tela deve **bloquear a dispensação** caso a enfermagem não tenha validado no mês o teste Beta hCG negativo e a aplicação do anticoncepcional injetável (contornando a falha física em que o paciente pulava a etapa da enfermagem)[cite: 9, 10, 14, 15].
  - **Verificação:** Testar a liberação e o bloqueio automático de segurança na interface[cite: 9, 15].

- [ ] **Tarefa 4.7: Tela - Vigilância Epidemiológica, Árvore de Contatos e Controle de Longo Prazo**
  - **Ação:** Desenvolver os módulos de:
    - *Árvore de Contatos:* Listagem de coabitantes, registro de vacinação BCG e Testes Rápidos (com conversão automática para paciente ativo em caso de sintomas positivos)[cite: 9, 15].
    - *Controle Quinquenal (5 Anos):* Módulo de acompanhamento anual pós-cura para detecção de falência terapêutica em baciloscopias positivas[cite: 9, 15].
    - *Reações Hansênicas:* Gestão paralela de inflamações (Tipo 1 e Tipo 2) e distinção entre Tratamento de Reação (< 5 anos) e Recidiva (> 5 anos / Novo SINAN)[cite: 9, 15].
  - **Verificação:** Simular o fluxo de um contato reagente e validar a regra de conversão para tratamento[cite: 9, 15].