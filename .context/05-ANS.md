# Espelhamento de Tela: Avaliação Neurológica Simplificada (ANS)

Este documento descreve detalhadamente a estrutura, os campos e as regras de preenchimento do "Formulário para Avaliação Neurológica Simplificada e Classificação do Grau de Incapacidade Física em Hanseníase" do Ministério da Saúde, adaptado para a interface digital do sistema[cite: 9]. O cabeçalho de identificação foi suprimido, pois o sistema herdará os dados do paciente diretamente da admissão/triagem.

## 1. Estrutura Temporal (As 4 Avaliações)
O formulário é dividido em colunas para registrar até 4 avaliações evolutivas (1ª, 2ª, 3ª e 4ª)[cite: 9]. 
*   **Dinâmica Digital:** No sistema, cada nova avaliação deve registrar automaticamente a data atual e apresentar os campos divididos lateralmente entre o lado **Direito (D)** e o lado **Esquerdo (E)** do paciente[cite: 9].

## 2. Bloco: FACE
Avaliação focada nas queixas e integridade do nariz e dos olhos, dividida por lado (D e E)[cite: 9].

### Nariz
*   **Queixas:** Campo de texto[cite: 9].
*   **Ressecamento:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Ferida:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Perfuração de septo:** Opções Sim (`S`) ou Não (`N`)[cite: 9].

### Olhos
*   **Queixas:** Campo de texto[cite: 9].
*   **Diminuição da sensibilidade da córnea:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Diminuição da força muscular das pálpebras superiores:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Fecha olhos sem força:** Campo aberto para anotação[cite: 9].
*   **Fecha olhos com força (Fenda):** Registrar valor numérico em milímetros (`mm`) ou `0` (zero) caso haja ausência de fenda[cite: 9].
*   **Triquíase:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Ectrópio:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Opacidade corneana:** Opções Sim (`S`) ou Não (`N`)[cite: 9].
*   **Acuidade visual:** Campo numérico (anotação em decimal). O teste utiliza a tabela de optotipos "E" a uma distância de 3 metros[cite: 9].

## 3. Bloco: MEMBROS SUPERIORES
Avaliação de nervos, força e sensibilidade dos braços e mãos[cite: 9].

*   **Queixas:** Campo de texto[cite: 9].
*   **Palpação de Nervos (Lados D e E):**
    *   Nervos avaliados: `Radial`, `Ulnar`, `Mediano`[cite: 9].
    *   Legenda de preenchimento: `Normal (N)`, `Espessado (E)`, `Dor (D)`, `Choque (C)`[cite: 9].
*   **Avaliação de Força Motora (Lados D e E):**
    *   Ações testadas: 
        1. Elevar o punho/Extensão do punho (nervo radial)[cite: 9].
        2. Abrir o dedo mínimo/Abdução do 5º dedo (nervo ulnar)[cite: 9].
        3. Elevar o polegar/Abdução do polegar (nervo mediano)[cite: 9].
    *   Escala de preenchimento numérico: `Forte (5)`, `Resistência Parcial (4)`, `Movimento completo (3)`, `Movimento Parcial (2)`, `Contração (1)`, `Paralisado (0)`[cite: 9].
    *   Escala alternativa aceita: `Forte (F)`, `Diminuída (D)`, `Paralisado (P)`[cite: 9].
*   **Inspeção e Avaliação Sensitiva (O Mapa das Mãos - UI/UX):**
    *   **Requisito de Interface:** O sistema **deve replicar visualmente o desenho das duas mãos (D e E)** presentes no formulário original, contendo os pontos circulares exatos de teste[cite: 9]. A interação deve permitir que o usuário clique diretamente sobre os pontos no desenho para registrar o resultado[cite: 9].
    *   O ponto localizado fora da palma da mão indica a avaliação da região dorsal entre o polegar e indicador, inervado pelo radial[cite: 9].
    *   Anotações adicionais a serem suportadas na interface: `Garra móvel (M)`, `Garra rígida (R)`, `Reabsorção (Triângulo tracejado)`, `Lesões tróficas (Estrela)`, `Lesões traumáticas (X)`[cite: 9].

## 4. Bloco: MEMBROS INFERIORES
Avaliação de nervos, força e sensibilidade das pernas e pés[cite: 9].

*   **Queixas:** Campo de texto[cite: 9].
*   **Palpação de Nervos (Lados D e E):**
    *   Nervos avaliados: `Fibular`, `Tibial`[cite: 9].
    *   Legenda: `Normal (N)`, `Espessado (E)`, `Dor (D)`, `Choque (C)`[cite: 9].
*   **Avaliação de Força Motora (Lados D e E):**
    *   Ações testadas:
        1. Elevar o hálux/Extensão de hálux (nervo fibular)[cite: 9].
        2. Elevar o pé/Dorsiflexão do pé (nervo fibular)[cite: 9].
    *   Legenda: Escala de `0 a 5` ou `F, D, P` (mesma dos membros superiores)[cite: 9].
*   **Inspeção e Avaliação Sensitiva (O Mapa dos Pés - UI/UX):**
    *   **Requisito de Interface:** O sistema **deve replicar visualmente o desenho dos dois pés (D e E)**, permitindo o clique interativo sobre os pontos de teste padronizados[cite: 9].
    *   O ponto localizado fora da planta do pé indica a avaliação da região dorsal entre o hálux e o 2º artelho, inervado pelo fibular[cite: 9].
    *   Aceita as mesmas marcações adicionais das mãos (Garras, Reabsorção, Lesões)[cite: 9].

## 5. Escala de Cores dos Monofilamentos (Para Mãos e Pés)
A interface dos mapas interativos deve seguir a legenda oficial de registro das cores[cite: 9]:
*   `Verde (0,05 g)`: Preencher o círculo na cor verde[cite: 9].
*   `Azul (0,2 g)`: Preencher o círculo na cor azul[cite: 9].
*   `Violeta/Roxa (2,0 g)`: Preencher o círculo na cor violeta/roxa[cite: 9].
*   `Vermelho (4,0 g)`: Preencher o círculo na cor vermelha[cite: 9].
*   `Laranja (10,0 g)`: Marcar o círculo com X na cor vermelha[cite: 9].
*   `Rosa (300 g)`: Circular na cor vermelha sem preencher[cite: 9].
*   `Não sentiu Rosa (300 g)`: Preencher na cor preta[cite: 9].

## 6. Bloco: RESULTADOS E GRAU DE INCAPACIDADE
Tabela de consolidação da avaliação[cite: 9].
*   **Campos da Tabela Final:**
    *   Data da Avaliação[cite: 9].
    *   Grau Olhos: D(a) e E(b)[cite: 9].
    *   Grau Mãos: D(c) e E(d)[cite: 9].
    *   Grau Pés: D(e) e E(f)[cite: 9].
    *   `Maior Grau`: O valor mais alto (0, 1 ou 2)[cite: 9].
    *   `Soma (a+b+c+d+e+f)`: Somatória total[cite: 9].
*   **Identificação:** Assinatura, Carimbo e Observações Importantes[cite: 9].

## 7. Classificação do Grau de Incapacidade Física (Legenda Oficial Completa)
O sistema deve conter essas regras exatas (seja via *tooltip*, aba de ajuda ou validação automática) para definir o Grau de Incapacidade[cite: 9]:

### GRAU 0
*   **Olhos:** Força muscular das pálpebras preservadas. Consegue ocluir com força e formação de pregas palpebrais simétricas e com grande resistência à abertura da pálpebra forçada pelo examinador. E Sensibilidade da córnea preservada. E Acuidade visual $\ge$ 0,1 (Tabela logarítmica) ou Conta dedos a 6 metros[cite: 9].
*   **Mãos:** Força muscular das mãos preservada. E Sensibilidade palmar preservada: sente o monofilamento 2 g (violeta/roxa)[cite: 9].
*   **Pés:** Força muscular dos pés preservada. E Sensibilidade plantar preservada: sente o monofilamento 2 g (violeta/roxa)[cite: 9].

### GRAU 1
*   **Olhos:** Diminuição da força muscular das pálpebras sem deficiências visíveis: Apresenta resistência mínima à abertura forçada pelo examinador. E/OU Diminuição ou perda da sensibilidade da córnea: Resposta demorada ou ausente ao toque do fio dental ou diminuição/ausência do piscar[cite: 9].
*   **Mãos:** Diminuição da força muscular da(s) mão(s) sem deficiências visíveis. E/OU Alteração da sensibilidade palmar: não sente o monofilamento 2 g (violeta/roxa)[cite: 9].
*   **Pés:** Diminuição da força muscular do(s) pé(s) sem deficiências visíveis. E/OU Alteração da sensibilidade plantar: não sente o monofilamento 2 g (violeta/roxa)[cite: 9].

### GRAU 2
*   **Olhos:** Deficiência(s) visível (eis) causada(s) pela hanseníase, como: Lagoftalmo, Ectrópio, Triquíase, Opacidade corneana. E/OU Acuidade visual < 0,1 (Tabela logarítmica) ou não conta dedos a 6 metros, excluídas outras causas[cite: 9].
*   **Mãos:** Deficiência(s) visível (eis) causada(s) pela hanseníase, como: Garras, Reabsorção, Atrofia muscular, Mão caída, Lesões tróficas*, Lesões traumáticas*[cite: 9].
*   **Pés:** Deficiência (s) visível(eis) causada(s) pela hanseníase, como: Garras, Reabsorção, Atrofia muscular, Pé caído, Lesões tróficas*, Lesões traumáticas*[cite: 9].

### NOTAS COMPLEMENTARES DA LEGENDA
*   **Inspeção e avaliação sensitiva:** 
    1. O círculo fora da palma da mão indica a avaliação da região dorsal entre o polegar e indicador, inervado pelo radial[cite: 9]. 
    2. O círculo fora da planta do pé indica a avaliação da região dorsal entre o hálux e o 2º artelho, inervado pelo fibular[cite: 9].
*   **ATENÇÃO:** As deficiências classificadas como grau 1 e/ou 2, somente serão atribuídas à hanseníase quando excluídas outras causas[cite: 9].
*   ***Lesões:** considerar lesões em áreas com alteração de sensibilidade (não sente 2g)[cite: 9].