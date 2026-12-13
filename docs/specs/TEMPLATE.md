# Spec NNNN: <título>

**PRD:** [NNNN](../prd/NNNN-slug.md)

## Seams de teste

Onde a funcionalidade será testada, preferindo seams existentes e o mais alto possível (idealmente um só). Ex.: "rotas Hono via `api.request()` com Mongo em memória" ou "parser X com teste de unidade".

## Modelo de dados

Coleções do Mongo, schemas Zod (formato, não código completo), índices, referências entre documentos e regras de integridade que o código precisa garantir (ADR 0002).

## Interfaces

Funções de domínio do server, rotas da API (método, caminho, entrada, saída, erros) e páginas afetadas.

## Decisões técnicas

Escolhas feitas e o porquê. Se alguma for difícil de reverter e surpreendente, vira ADR.

## Testes

O que será testado em cada seam. Testes verificam comportamento externo, nunca detalhes de implementação.

## Fora de escopo

O que fica para depois.
