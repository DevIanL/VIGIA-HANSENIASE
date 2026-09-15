# Regras de Negócio e Jornada do Ambulatório (Minimundo)

## Visão Geral do Serviço
- Ambulatório de especialidade centralizado, operando em "portas abertas" exclusivamente no período da manhã[cite: 6, 7].
- Foco em territorialização, espelhamento interno de fichas do SINAN, prevenção de abandono e controle de contatos[cite: 6].

## Fases do Fluxo Clínico e Físico
1. **Fase 1 - Acolhimento e Triagem:**
   - Registro sociodemográfico obrigatório (base SINAN)[cite: 6].
   - Territorialização com vínculo à Unidade Básica de Saúde (UBS) de referência e ao Agente Comunitário de Saúde (ACS)[cite: 6].
   - Desfechos: "Descartado" (encerra jornada clínica, mantém relatórios) ou "Suspeito" (avança para paciente)[cite: 6].
2. **Fase 2 - Avaliação Clínica e Diagnóstico (SOAP):**
   - *Body Map:* Mapeamento de lesões (cor, prurido, perda de pelos, testes de sensibilidade térmica, dolorosa e tátil)[cite: 6].
   - *Avaliação Neurológica Simplificada (ANS):* Força motora (0 a 5) e palpação de nervos (Radial, Ulnar, Mediano, Tibial, Fibular). Gera matematicamente o Grau de Incapacidade Física (GIF: 0, 1 ou 2)[cite: 6].
   - *Confirmação:* Geração de variáveis SINAN (Forma Clínica, Classificação Operacional PB/MB)[cite: 6].
3. **Fase 3 - Tratamento Mensal e Máquina de Alertas:**
   - Retornos obrigatórios a cada 28 dias para Poliquimioterapia (PQT: 6 meses PB ou 12 meses MB)[cite: 6].
   - Entrega dividida em **Dose Supervisionada** (tomada presencialmente na clínica) e restante domiciliar[cite: 6, 7].
   - Alertas automáticos e mudança de cor no dashboard (amarelo para vermelho) em caso de falta ou risco de abandono[cite: 6].
4. **Fase 4 - Rede de Apoio e Gestão Multidisciplinar:**
   - *Árvore Familiar / Contatos:* Mapeamento de coabitantes. Teste Rápido Reagente coloca o contato em monitoramento preventivo contínuo (só vira paciente ativo se apresentar sintomas clínicos)[cite: 6].
   - *Assistência Social, Psicologia e Fisioterapia:* Abas para acompanhamento de vulnerabilidades socioeconômicas (CadÚnico/Bolsa Família), saúde mental e reabilitação física[cite: 6].
5. **Fase 5 - Reações, Alta e Controle Quinquenal:**
   - *Controle de 5 Anos:* Acompanhamento anual pós-cura para baciloscopias positivas (detecção de falência terapêutica)[cite: 10].
   - *Reações Hansênicas:* Tratamento paralelo de inflamações (Tipo 1 ou 2). Sintomas em até 5 anos = Tratamento de Reação; após 5 anos = Recidiva (novo SINAN)[cite: 10].
   - *Planejamento Familiar Restrito (Contenção de Falha Física):* Existe um desvio geográfico onde o paciente pula a enfermagem e vai do médico direto à farmácia[cite: 11]. Para corrigir isso sistemicamente: a farmácia é travada no software para mulheres em idade fértil. A liberação exige que a enfermagem valide mensalmente o teste Beta hCG negativo e a aplicação do anticoncepcional[cite: 10, 11].