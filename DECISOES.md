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