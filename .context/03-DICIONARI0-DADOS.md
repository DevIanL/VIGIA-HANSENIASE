# Resumo do Mapeamento Relacional e Lógico

## Entidades Principais e Tabelas Físicas Mapeadas
1. **Unidade_Saude:** `(id_unidade [PK], nome_unidade, bairro)`[cite: 8]
2. **Pessoa:** Cadastro central (Master Patient Index) com dados sociodemográficos e FK para `id_unidade`[cite: 8].
3. **Atendimento_Triagem:** Logística de chegada com FK para `id_pessoa`[cite: 8].
4. **Avaliacao_Clinica:** Anamnese e investigações com FK para `id_pessoa`[cite: 8].
5. **Lesoes:** Mapeamento de manchas ligado à `id_avaliacao_clinica`[cite: 8].
6. **Avaliacao_Neurologica:** Dados de nervos e monofilamentos armazenados via `JSONB` com FK para `id_pessoa`[cite: 8].
7. **Investigacao_Laboratorial:** Baciloscopias e exames com FK para `id_pessoa`[cite: 8].
8. **Confirmacao_diagnostico:** Ficha oficial SINAN com FK para `id_pessoa`[cite: 8].
9. **Registro_Doses:** Controle mensal de cartelas com FK para `id_confirmacao`[cite: 8].
10. **Monitoramento_Contato:** Acompanhamento preventivo de contatos com FK para `id_pessoa`[cite: 8].
11. **Possui_Contato:** Tabela associativa (N:M) auto-relacionada na tabela `Pessoa` para rastreio familiar (Paciente Índice x Contato)[cite: 8].

# Dicionário de Dados Detalhado - Sistema VigiaHanseníase

Este documento descreve todas as entidades do banco de dados relacional (PostgreSQL), seus atributos, tipos técnicos e regras de domínio, servindo como referência estrita para a geração de código pelo backend.

---

## 1. Unidade_Saude
Representa o ambulatório especializado ou unidade de atenção primária (UBS) responsável pelo paciente[cite: 8].
- **id_unidade** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **nome_unidade** [VARCHAR(255)]: Nome do estabelecimento de saúde (Ex: CMPDS)[cite: 8].
- **bairro** [VARCHAR(255)]: Bairro de localização da unidade[cite: 8].

---

## 2. Pessoa
Entidade central do sistema (Master Patient Index). Armazena o cadastro básico de pacientes e contatos epidemiológicos, evitando duplicidade de dados[cite: 8].
- **id_pessoa** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **nome_completo** [VARCHAR(255)]: Nome completo do paciente/contato[cite: 8].
- **data_nascimento** [DATE]: Data de nascimento[cite: 8].
- **cartao_sus** [VARCHAR(15)]: Número do Cartão Nacional de Saúde (15 dígitos)[cite: 8].
- **cpf** [VARCHAR(11)]: CPF só com dígitos, único e opcional; o dígito verificador é conferido na gravação.
- **telefone** [VARCHAR(20)]: Telefone de contato[cite: 8].
- **sexo** [CHAR(1)]: Sexo biológico ('M' ou 'F')[cite: 8].
- **rg** [VARCHAR(20)]: Registro Geral[cite: 8].
- **estado_civil** [VARCHAR(50)]: Estado civil[cite: 8].
- **cor** [VARCHAR(20)]: Classificação de cor/raça (IBGE)[cite: 8].
- **escolaridade** [VARCHAR(100)]: Nível de escolaridade (SINAN)[cite: 8].
- **nome_mae** [VARCHAR(255)]: Nome da mãe[cite: 8].
- **nome_pai** [VARCHAR(255)]: Nome do pai (Pode ser nulo)[cite: 8].
- **endereco** [VARCHAR(255)]: Logradouro e número[cite: 8].
- **bairro** [VARCHAR(255)]: Bairro de residência[cite: 8].
- **municipio** [VARCHAR(255)]: Município de residência[cite: 8].
- **ponto_referencia** [VARCHAR(255)]: Referência para o endereço[cite: 8].
- **status_geral** [VARCHAR(50)]: Situação atual no ambulatório (Suspeito, Em Tratamento, Monitoramento)[cite: 8].
- **gestante** [BOOLEAN]: Indica se está gestante (Requisito SINAN)[cite: 8].
- **trimestre_gestacao** [INTEGER]: Trimestre da gestação (1, 2, 3 ou Nulo)[cite: 8].
- **id_unidade** [FK]: Chave estrangeira referenciando a Unidade de Saúde de referência[cite: 8].

---

## 3. Atendimento_Triagem
Registro da recepção do paciente. Documenta a logística da chegada antes do atendimento médico[cite: 8].
- **id_triagem** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **data_hora_atendimento** [TIMESTAMP]: Data e hora exata da chegada[cite: 8].
- **origem_encaminhamento** [VARCHAR(100)]: De onde o paciente veio (Demanda Espontânea, UBS)[cite: 8].
- **desfecho** [VARCHAR(100)]: Ação tomada pela recepção/triagem (Encaminhado para Consulta, Descartado)[cite: 8].
- **observacoes_iniciais** [TEXT]: Notas da equipe de enfermagem/recepção[cite: 8].
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 4. Avaliacao_Clinica
Histórico da consulta médica (anamnese e levantamento da suspeita clínica)[cite: 8].
- **id_avaliacao_clinica** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **data_hora_avaliacao_clinica** [TIMESTAMP]: Data e hora da consulta[cite: 8].
- **motivo_investigacao_clinica** [VARCHAR(100)]: Motivo médico da investigação[cite: 8].
- **tempo_doenca_meses** [INTEGER]: Tempo relatado com os sintomas[cite: 8].
- **historia_resumida** [TEXT]: Relato clínico do paciente[cite: 8].
- **foco_suspeito** [TEXT]: Análise médica preliminar[cite: 8].
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 5. Lesoes
Mapeamento gráfico (O 'bonequinho' dermatológico). Subordinado diretamente à Avaliação Clínica[cite: 8].
- **id_lesao** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **coordenada_x** [INTEGER / FLOAT]: Posição X no canvas da interface visual[cite: 8].
- **coordenada_y** [INTEGER / FLOAT]: Posição Y no canvas[cite: 8].
- **regiao_anatomica** [VARCHAR(100)]: Nome da região do corpo (Ex: Antebraço Direito)[cite: 8].
- **tipo_lesao** [VARCHAR(50)]: Característica dermatológica (Mácula, Pápula, Placa)[cite: 8].
- **descricao_especifica** [TEXT]: Detalhes específicos (ex: ausência de sensibilidade térmica)[cite: 8].
- **id_avaliacao_clinica** [FK]: Chave estrangeira referenciando a Avaliação Clínica[cite: 8].

---

## 6. Avaliacao_Neurologica
Registro da Avaliação Neurológica Simplificada (ANS). Utiliza campos estruturados (JSONB) para mapeamento complexo do corpo[cite: 8].
- **id_avaliacao_neurologica** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **data_hora_avaliacao_neurologica** [TIMESTAMP]: Data e hora do exame[cite: 8].
- **momento_avaliacao** [VARCHAR(50)]: Marco do acompanhamento (Inicial/Diagnóstico, Retorno, Alta)[cite: 8].
- **grau_incapacidade_olhos** [INTEGER]: Grau de Incapacidade (0, 1 ou 2)[cite: 8].
- **grau_incapacidade_maos** [INTEGER]: Grau de Incapacidade (0, 1 ou 2)[cite: 8].
- **grau_incapacidade_pes** [INTEGER]: Grau de Incapacidade (0, 1 ou 2)[cite: 8].
- **grau_incapacidade_maior** [INTEGER]: O maior grau computado entre olhos, mãos e pés[cite: 8].
- **grau_incapacidade_olho_direito / _olho_esquerdo / _mao_direita / _mao_esquerda / _pe_direito / _pe_esquerdo** [INTEGER]: Grau por lado (0, 1 ou 2) — as colunas a–f da tabela de resultados do formulário (reforma da ANS, `.context/05-ANS.md`).
- **soma_graus_incapacidade** [INTEGER]: Soma a+b+c+d+e+f (0 a 12); nula se algum lado não foi avaliado.
- **mapa_rosto_olhos** [JSONB]: Estrutura aninhada bilateral da face: nariz e olhos, com queixas[cite: 8].
- **mapa_palpacao_nervos** [JSONB]: Nervos por membro (superiores: Radial, Ulnar, Mediano; inferiores: Fibular, Tibial), com Espessado/Dor/Choque por lado[cite: 8].
- **mapa_forca_motora** [JSONB]: Força (0 a 5) por ação testada, deficiências visíveis e queixas de mãos e pés[cite: 8].
- **mapa_sensibilidade_monofilamentos** [JSONB]: Cor do monofilamento por ponto e anotações (garras, reabsorção, lesões) nas mãos e pés[cite: 8].
- **observacoes** [TEXT]: Observações importantes do formulário.
- **profissional_responsavel** [FK]: Usuário que examinou — a assinatura/carimbo da ficha.
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 7. Investigacao_Laboratorial
Acompanhamento de exames solicitados e seus resultados (Baciloscopia, Biópsia, Sangue)[cite: 8].
- **id_investigacao_laboratorial** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **tipo_exame** [VARCHAR(50)]: Nome do procedimento (Baciloscopia, Exame de Sangue)[cite: 8].
- **status** [VARCHAR(50)]: Estado do pedido (Solicitado, Concluído)[cite: 8].
- **data_solicitacao** [DATE]: Data do pedido médico[cite: 8].
- **data_resultado** [DATE]: Data em que o laudo ficou pronto (Pode ser nulo)[cite: 8].
- **resultado_conclusao** [VARCHAR(100)]: Desfecho rápido do exame (Positivo, Negativo)[cite: 8].
- **dados_laudo** [JSONB]: Detalhes complementares e taxas específicas[cite: 8].
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 8. Confirmacao_diagnostico
Ficha oficial de notificação (SINAN). Marca a entrada da pessoa como paciente em tratamento ativo[cite: 8].
- **id_confirmacao** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **numero_sinan** [VARCHAR(50)]: Código oficial do Ministério da Saúde[cite: 8].
- **data_notificacao** [DATE]: Data de encerramento do diagnóstico[cite: 8].
- **forma_clinica** [VARCHAR(50)]: Classificação médica (Indeterminada, Tuberculóide, Dimorfa, Virchowiana, Neural Pura)[cite: 8].
- **classificacao_operacional** [VARCHAR(10)]: PB (Paucibacilar) ou MB (Multibacilar)[cite: 8].
- **esquema_terapeutico** [VARCHAR(50)]: Tratamento indicado (PQT-PB, PQT-MB)[cite: 8].
- **classificacao_epidemiologica** [VARCHAR(50)]: Status histórico (Caso Novo, Recidiva, Transferência)[cite: 8].
- **modo_deteccao** [VARCHAR(50)]: Como o sistema de saúde o encontrou[cite: 8].
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 9. Registro_Doses
Controle mensal das visitas do paciente para tomar a Poliquimioterapia (PQT)[cite: 8].
- **id_registro_dose** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **data_visita** [DATE]: Dia do comparecimento[cite: 8].
- **numero_dose** [INTEGER]: Qual mês de tratamento (1 a 12)[cite: 8].
- **peso_atual** [DECIMAL(5,2)]: Peso corporal no dia da dose[cite: 8].
- **tipo_cartela** [VARCHAR(50)]: Blister entregue (Ex: PQT-U Adulto MB)[cite: 8].
- **presenca_reacao_adversa** [BOOLEAN]: Marcador de alerta médico[cite: 8].
- **conduta_medica** [TEXT]: Anotações do profissional[cite: 8].
- **id_confirmacao** [FK]: Chave estrangeira referenciando a Confirmação de Diagnóstico[cite: 8].

---

## 10. Monitoramento_Contato
Acompanhamento anual preventivo de 1 ano focado exclusivamente nos contatos que tiveram teste rápido reagente[cite: 8].
- **id_monitoramento** [UUID / BIGSERIAL]: Chave Primária[cite: 8].
- **data_avaliacao** [DATE]: Dia da visita[cite: 8].
- **mes_acompanhamento** [INTEGER]: Mês de retorno (3, 6, 12)[cite: 8].
- **apresentou_sintomas** [BOOLEAN]: Alerta que aciona a triagem para investigação[cite: 8].
- **conduta** [TEXT]: Ação tomada pelo profissional[cite: 8].
- **id_pessoa** [FK]: Chave estrangeira referenciando a Pessoa[cite: 8].

---

## 11. Possui_Contato (Tabela Associativa N:M)
Resolve a relação entre pacientes e seus familiares, armazenando o rastreio da casa sem duplicar cadastros. **Nota para a IA: Trata-se de um auto-relacionamento da tabela Pessoa**[cite: 12].
- **id_paciente_indice** [FK][PK]: Referência à Pessoa (Paciente)[cite: 12].
- **id_contato** [FK][PK]: Referência à Pessoa (Familiar/Contato)[cite: 12].
- **grau_parentesco** [VARCHAR(50)]: Ligação entre eles (Mãe, Cônjuge)[cite: 12].
- **tipo_contato** [VARCHAR(50)]: Domiciliar ou Social[cite: 12].
- **data_teste_rapido** [DATE]: Quando realizou o teste imunológico (Pode ser nulo)[cite: 12].
- **resultado_teste_rapido** [VARCHAR(20)]: Reagente, Não Reagente, Inconclusivo[cite: 12].
- **desfecho_conduta** [VARCHAR(50)]: Vacinação BCG, Vigilância Ativa[cite: 12].