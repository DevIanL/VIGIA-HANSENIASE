# Regras de Stack e Padrões Tecnológicos

## Backend
- Linguagem: Python 3.12+[cite: 9]
- Framework: Django + Django REST Framework (DRF)[cite: 9]
- Verificação de Tipos: Obrigatório uso de Type Hinting estrito validado via `mypy`[cite: 9].
- Linter: Ruff[cite: 9]

## Frontend
- Biblioteca: React com TypeScript (regras estritas de compilação ativadas)[cite: 9].
- Estilização: Tailwind CSS v3 (travado na v3 para evitar divergências de sintaxe com modelos de IA)[cite: 9].

## Infraestrutura e Dados
- Banco Relacional e Semi-estruturado: PostgreSQL (com suporte a colunas `JSONB`)[cite: 8, 9].
- Cache e Filas: Redis + Celery para processamento assíncrono e motor de alertas[cite: 9].
- Orquestração: Docker e Docker Compose[cite: 9].