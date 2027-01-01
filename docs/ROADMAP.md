# Roadmap

Ordem planejada das funcionalidades. Cada item vira um PRD (`/prd`) quando chegar a vez; a coluna PRD aponta para ele.

| # | Funcionalidade | Status | PRD |
|---|---|---|---|
| 1 | Importador do Catalog a partir de URLs da Panini | em andamento | [0001](prd/0001-importador-panini.md) |
| 2 | Navegar e buscar no Catalog | em andamento | [0002](prd/0002-navegar-e-buscar-no-catalog.md) |
| 3 | Collection e Wishlist | em andamento | [0003](prd/0003-collection-e-wishlist.md) |
| 4 | Corrections (resolve as Pending Publications; vem antes da cronologia, que depende de Issues certas) | a fazer | – |
| 5 | Cronologia baseada em Issues | a fazer | – |
| 6 | Login e acesso para amigos (o Backfill, "Completar pela loja", passa a ser só de administradores; substitui o User provisório, [#66](https://github.com/edutdutra/society-comics/issues/66)) | em andamento | [0004](prd/0004-login-e-acesso-para-amigos.md) |
| 7 | Deploy (colocar o app no ar para os amigos entrarem) | a fazer | – |
| 8 | Atualizar Publications já importadas, respeitando as Corrections (datas de pré-venda, histórico de preço) | a fazer | – |
| 9 | Recursos sociais entre Users (ideias para discutir: ver a Collection de um amigo, compartilhar a Lista de desejos, ver quais amigos têm uma Publication) | a fazer | – |
| 10 | Inventário e próximas compras: o estado "a caminho" (On Order) e o Modo compra, acompanhar uma Publisher Collection (Followed Collection) e o filtro "próxima compra" | em andamento | [0005](prd/0005-inventario-e-proximas-compras.md) |

Status: `a fazer` → `em PRD` → `em andamento` → `feito`.

## Fora do roadmap por enquanto

- Importar a base do Notion: avaliar depois de ver a exportação.
- Próxima compra com as avulsas: hoje o filtro "Próxima compra" deixa de fora os desejos sem coleção da editora ou sem número (edições avulsas, especiais). Pensar se eles devem entrar, e como, sem o filtro virar a Lista de desejos inteira (decisão da #97).

## Notas para a spec do importador

Levantado em 2026-12-13 contra a API GraphQL pública da Panini (`https://panini.com.br/graphql`, Magento 2, sem login):

- **Atributos:** os atributos próprios da Panini só vêm por `custom_attributesV2`: `isbn`, `product_contains` ("Conteúdo original", em HTML), `collection`/`collection_code`, `number`, `author`, `pages`, `binding_description`, `release_date`, `is_pre_sale`, `cloudimage_base_image_full` (capa). Esse campo dá erro do servidor em cerca de 11% dos produtos. Dividir a consulta em partes com `filters:` recupera a maioria dos valores. O que nem a divisão recupera vem da página do produto (ver a spec 0001).
- **Identidade:** o ISBN é único e válido em quase todos os produtos, e as capas variantes têm ISBN próprio. O SKU também é único, no padrão `[A-Z]{5}\d{3}`, com sufixo `V…` para variante e `R…` para reimpressão.
- **URLs de produto:** `panini.com.br/<url_key>`. O `route(url:)` da API resolve produto, categoria e redirecionamentos 301.
- **URLs de listagem:**
  - Os filtros do site são `?<atributo>=<texto>` (valores múltiplos como `attr[0]=`, `attr[1]=`) e correspondem a `products(filter:)` com `{eq|in: texto}`.
  - Busca: `/catalogsearch/result/?q=` corresponde a `products(search:)`.
  - Exceções: `collection=<texto>` não funciona na API, que só filtra por `collection_code`; `author` não existe como filtro.
  - Ordenação e página: `product_list_order`, `p` e `product_list_limit`.
- **Paginação:** o `total_count` às vezes passa da quantidade de itens entregues. Pagine até a lista vir vazia e tire duplicatas por SKU.
- **Limites:** não há limite de requisições visível. A API recusa mais de 10 aliases por consulta.
