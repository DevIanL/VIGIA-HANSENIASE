# Dados obrigatórios por etapa da jornada

Complementa o minimundo (`02-REGRAS-NEGOCIO-MINIMUNDO.md`) e o dicionário
(`03-DICIONARI0-DADOS.md`): diz **quais registros precisam existir** para que a situação de
uma pessoa (`status_geral`) seja coerente com o prontuário dela.

O sistema **não trava** cadastros incompletos. Esta matriz é o roteiro de preenchimento e o
contrato da simulação: `manage.py popular_simulacao` só gera pessoas que a cumprem, e
`manage.py popular_simulacao --verificar` confere qualquer banco contra ela — inclusive
depois de cadastros feitos à mão pela tela.

---

## 1. Toda pessoa

Cadastro com os dados sociodemográficos do SINAN: nome, data de nascimento, sexo, cor/raça,
escolaridade e estado civil; endereço, bairro, município, **UBS de referência** e **ACS**.
CPF, Cartão SUS e RG são esperados no paciente; o contato domiciliar pode ficar sem eles.

## 2. Matriz situação → registros

| Situação | Como se chega | Registros que precisam existir |
|---|---|---|
| **Suspeito** | Triagem encaminhada à consulta | Triagem `Encaminhado para consulta`. Pode ter avaliação clínica em andamento e exames `Solicitado`. **Sem** ficha SINAN. |
| **Descartado (balcão)** | Triagem descartada | Triagem `Descartado` com a observação do motivo. Nada clínico depois. |
| **Em tratamento** | Ficha SINAN aberta | Jornada diagnóstica completa (seção 3) + ficha SINAN sem data de alta + doses de 1 a *n*, uma a cada 28 dias. |
| **Pós-alta** | Alta por cura | Tudo de "em tratamento" + **todas** as doses do esquema + ANS de `Alta` + ficha encerrada `Cura` + um acompanhamento pós-alta para cada ano já completado desde a alta (até 5). |
| **Abandono / Óbito / Transferido** | Alta com o tipo correspondente | Jornada diagnóstica + doses parciais + ficha encerrada com o tipo de alta. |
| **Descartado (erro de diagnóstico)** | Alta `Erro de diagnóstico` | Jornada diagnóstica + ficha encerrada. Em geral um exame (biópsia) que desfez o diagnóstico. |
| **Contato em vigilância** | Cadastrado pela árvore de contatos | Vínculo com um paciente índice. Teste rápido pode estar pendente ou não reagente. |
| **Monitoramento de contato** | Teste rápido reagente | Vínculo com teste `Reagente` + avaliações de monitoramento (3, 6, 12 meses) sem sintoma. |
| **Suspeito vindo de contato** | Sintoma no monitoramento | Vínculo reagente + monitoramento **com sintoma** + triagem de origem `Contato intradomiciliar`. |

## 3. Jornada diagnóstica (antes de qualquer ficha SINAN)

Toda pessoa notificada tem, com data **igual ou anterior** à primeira notificação:

1. **Triagem** encaminhada à consulta.
2. **Avaliação clínica** com pelo menos uma lesão no body map, com cor e as três
   sensibilidades (térmica, dolorosa, tátil) preenchidas. Exceção: forma neural pura, que
   não tem lesão de pele.
3. **ANS de momento `Inicial`** — é dela que sai o GIF do diagnóstico.
4. **Baciloscopia concluída** — positiva no multibacilar, em geral negativa no paucibacilar.

E, a partir da notificação:

5. **Atendimento de Serviço Social** (renda, CadÚnico, moradia).
6. **Pelo menos um contato mapeado** na árvore de contatos.

Fisioterapia é esperada quando o GIF é 1 ou 2; Psicologia, quando há sofrimento relatado.
Nenhuma das duas é obrigatória para a situação ser coerente.

## 4. Regras de data

- Dose *N* cai 28 dias depois da dose *N − 1*; a dose 1 é tomada no dia da notificação.
- A contagem do motor de alertas parte da última dose (ou da notificação, se não houve
  nenhuma): amarelo a partir do dia 21, vermelho a partir do dia 29.
- A data de alta é igual ou posterior à última dose.
- O acompanhamento pós-alta do ano *A* acontece depois de *A* anos da alta.
- Monitoramento de contato do mês *M* acontece *M* meses depois do teste rápido.
- Recidiva: ficha nova com classificação epidemiológica `Recidiva`; a ficha antiga continua
  no histórico, encerrada por cura.

## 5. Situações que dependem de outro registro

| Situação | Registro que a sustenta |
|---|---|
| Mulher com menos de 55 anos com reação Tipo 2 em uso de talidomida | Validação de planejamento familiar **do mês** (Beta hCG negativo + anticoncepcional aplicado). Sem ela a farmácia bloqueia — o que é um estado válido, não uma incoerência. |
| Reação hansênica | A classificação (reação × recidiva) é calculada pela distância até a última alta por cura. |
| GIF | Calculado dos achados da ANS; nunca digitado. |

## 6. Esquemas terapêuticos na simulação

| Esquema | Doses previstas (`tasks.DOSES_PREVISTAS`) |
|---|---|
| PQT-PB | 6 |
| PQT-MB | 12 |
| PQT-U | 6 |

A simulação usa PQT-U apenas em casos paucibacilares: `DOSES_PREVISTAS` conta PQT-U como
6 doses mesmo no multibacilar, em que o esquema dura 12. Confirmar com a equipe antes de
usar PQT-U em MB (pendência de esquema terapêutico no `CLAUDE.md`).
