# Spec NNNN: <título>

**PRD:** [NNNN](../prd/NNNN-slug.md)

## Seams de teste

Onde a funcionalidade será testada, preferindo seams existentes e o mais alto possível (idealmente um só). Ex.: "funções do módulo `catalog` contra Mongo em memória" ou "rotas Hono via `api.request()`".

## Modelo de dados

Coleções do Mongo, schemas Zod (formato, não código completo), índices, referências entre documentos e regras de integridade que o código precisa garantir (ADR 0002).

## Interfaces

Funções públicas dos módulos de domínio, rotas da API (método, caminho, entrada, saída, erros) e páginas afetadas.

## Decisões técnicas

Escolhas feitas e o porquê. Se alguma for difícil de reverter e surpreendente, vira ADR.

## Testes

O que será testado em cada seam. Testes verificam comportamento externo, nunca detalhes de implementação.

## Fora de escopo

O que fica para depois.
