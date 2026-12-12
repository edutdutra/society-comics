# Roadmap

Ordem planejada das funcionalidades. Cada item vira um PRD (`/prd`) quando chegar a vez; a coluna PRD aponta para ele.

| # | Funcionalidade | Status | PRD |
|---|---|---|---|
| 1 | Importador do Catalog a partir da Panini (DC), com Corrections que sobrevivem a reimportações | a fazer | – |
| 2 | Navegar e buscar no Catalog | a fazer | – |
| 3 | Collection e Wishlist | a fazer | – |
| 4 | Cronologia baseada em Issues | a fazer | – |
| 5 | Login e acesso para amigos | a fazer | – |

Status: `a fazer` → `em PRD` → `em andamento` → `feito`.

## Fora do roadmap por enquanto

- Deploy (roda só local).
- Importar a base do Notion: avaliar depois de ver a exportação.
- Exibir sinopses e capas da Panini para outros usuários (restrição dos termos da Panini).

## Notas para o PRD do importador

Levantado em 2026-12-12: a Panini expõe uma API GraphQL pública em `https://panini.com.br/graphql` (Magento 2), sem login. A categoria DC é a de id `20`. Cada produto traz ISBN, coleção, número do volume, preço, páginas, acabamento, data de lançamento, autores e o campo `product_contains` ("Conteúdo original"), em texto livre como `Batman (2016) 45-50; DC Nation (2018) 0`. Ainda não confirmado: se produtos esgotados aparecem, se todo produto tem `product_contains` e se há limite de requisições.
