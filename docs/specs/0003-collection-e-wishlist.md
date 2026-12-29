# Spec 0003: Collection e Wishlist

**PRD:** [0003](../prd/0003-collection-e-wishlist.md)

## Seams de teste

São três seams. Não há teste de rota Hono: as rotas só repassam para os services, como no Backfill.

1. **Services de escrita (`CollectionService` e `WishlistService`)**, montados por `createServices(db)` sobre o Mongo em memória. Cobrem as regras de marcar, tirar e desfazer (PRD, histórias 3–22 e 44).
2. **`CatalogService`**, que só lê, com o Mongo em memória. Cobre as listas pessoais, o filtro "Tenho / Não tenho" e o estado de "tenho" e "quero" em cada cartão e em cada capa (histórias 23–42 e 45).
3. **Playwright**, que confere o que a pessoa vê: marcar no cartão e na página, o filtro, as duas páginas novas, o "Desfazer", os vazios e o erro. Não repete cada regra dos seams 1 e 2.

## Modelo de dados

Três coleções novas. `publications`, `series` e `issues` não mudam.

### `users`

| Campo | Tipo | Nota |
|---|---|---|
| `isOwner` | boolean | o dono do app. **Índice único parcial** em `isOwner: true`: há um só |
| `name` | string \| null | nulo até o login |

O documento do dono é criado na primeira vez que alguém precisa dele. O login (item 6 do ROADMAP) acrescenta o que faltar.

### `collection_items`

Um documento por capa que o usuário tem.

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | ObjectId | o dono do item |
| `publicationId` | ObjectId | a Publication |
| `coverSku` | string | a capa: `source.sku` da Publication para a principal, ou o `sku` de uma das `variants` |
| `addedAt` | Date | quando entrou, ou quando foi marcado de novo. É a ordem "adicionadas por último" |

**Índice único** em `(userId, publicationId, coverSku)`, **contando os apagados**. Cada capa tem um único documento para sempre:

- Tirar faz soft delete.
- Marcar de novo restaura o documento, com um `addedAt` novo.
- O "Desfazer" restaura o documento com o `addedAt` que ele já tinha, e o item volta para o mesmo lugar da lista.
- Uma criação ao mesmo tempo que outra, que bate no índice único, conta como "já tenho".

O mesmo índice atende ao `$lookup` das listas, que procura pelo prefixo `(userId, publicationId)`.

### `wishlist_items`

Um documento por desejo. Mesmo formato e mesmo índice único de `collection_items`, com uma diferença:

| Campo | Tipo | Nota |
|---|---|---|
| `coverSku` | string \| null | a capa desejada; `null` é "qualquer capa" |

### Sem cópia da Publication

Os itens não copiam nada da Publication ([ADR 0006](../adr/0006-listas-pessoais-leem-pelo-catalog.md)). A imagem da capa, o título e o resto vêm da Publication na leitura. Uma Publication apagada some das listas porque a leitura parte das Publications não apagadas, e volta quando é restaurada. Os itens dela continuam gravados.

### A capa sobrevive à assunção

Quando a capa principal assume uma Publication que só tinha a Variant, o SKU antigo sai de `source.sku` e vai para `variants` (spec 0002). Como o item guarda o SKU, ele continua apontando para a mesma capa física sem nenhuma escrita na Collection.

### Regras de integridade

Quem garante as regras são os services. O banco só garante a unicidade.

- **Capa válida:** `coverSku` é o `source.sku` da Publication ou o `sku` de uma das `variants`.
- **Desejo:** numa Publication, os desejos ativos de um usuário são um único "qualquer capa" ou uma ou mais capas específicas, nunca os dois.
- **Desejo atendido:** ter uma capa tira o desejo por ela e o "qualquer capa" da mesma Publication. O desejo por outra capa continua.
- **Não querer o que já tenho:** não há desejo ativo por uma capa que o usuário tem, nem "qualquer capa" de uma Publication da qual ele tem alguma capa.

Duas abas escrevendo ao mesmo tempo poderiam furar as duas últimas regras, porque a verificação e a escrita não são atômicas. Com um usuário só, isso fica aceito.

### Repositório base

O `BaseRepository` ganha `restore(id)`, que limpa o `deletedAt`. Os repositórios dos itens ganham a escrita "marcar": procura o item, apagados incluídos. Se existe apagado, restaura com `addedAt` novo; se existe ativo, não muda nada; se não existe, cria.

## Interfaces

### Quem está usando

Uma função ao lado de `getServices()` devolve o id do usuário atual. Hoje ela devolve o dono, que é criado na primeira chamada. O id não fica guardado no processo: o Next carrega o módulo uma vez para as páginas e outra para as rotas, e duas cópias podiam divergir. É provisória: com o login, ela vai ler a sessão ([#66](https://github.com/edutdutra/society-comics/issues/66)). As páginas e as rotas a chamam e passam o `userId` explícito para os services. Na API, ela entra em `ApiDeps`, para os testes injetarem.

### `CollectionService`

Recebe os repositórios de Publication, `collection_items` e `wishlist_items`. Fica em `Services.collection`.

```
CollectionChange = {
  added: string[],          // ids dos itens da Collection que entraram (ou voltaram)
  removed: string[],        // ids dos itens da Collection que saíram
  removedWishes: string[],  // ids dos desejos que saíram por causa da escrita
}
```

- **`add(userId, publicationId, coverSku?) → CollectionChange`**
  - Sem `coverSku`, vale a capa principal. É assim que marcam o "Tenho" do cartão de "Publicações" e o "comprei" de um desejo "qualquer capa".
  - Publication inexistente ou apagada: `publication_not_found`. Capa que não é dela: `cover_not_found`.
  - Marca o item (ver Repositório base). Se ele já estava ativo, `added` vem vazio.
  - Tira os desejos que a capa atende: o daquela capa e o "qualquer capa" da Publication.
- **`remove(userId, publicationId, coverSku?) → CollectionChange`**
  - Sem `coverSku`, tira todas as capas da Publication (o "Tenho" do cartão de "Publicações"). Com ele, tira só aquela.
  - Não confere a Publication. Tirar o que não existe devolve a mudança vazia.
- **`undo(userId, change) → CollectionChange`**
  - Apaga os itens de `added`, restaura os de `removed` com o `addedAt` antigo e restaura os desejos de `removedWishes`.
  - Não restaura um desejo que fere as regras de integridade, como o de uma capa que o usuário passou a ter.
  - Ignora ids que não são do usuário.
  - Devolve a mudança que fez, no mesmo formato.

### `WishlistService`

Recebe os repositórios de Publication, `wishlist_items` e `collection_items`. Fica em `Services.wishlist`.

```
WishlistChange = { added: string[], removed: string[] }
```

- **`add(userId, publicationId, coverSku: string | null) → WishlistChange`**
  - Publication inexistente ou apagada: `publication_not_found`. Capa que não é dela: `cover_not_found`.
  - Uma capa que o usuário tem, ou "qualquer capa" de uma Publication da qual ele tem alguma: `wish_cover_owned`.
  - Uma capa específica tira o "qualquer capa" da Publication, e "qualquer capa" tira as capas específicas. O que saiu vai em `removed`.
  - Repetir um desejo que já existe não muda nada.
- **`remove(userId, publicationId, coverSku?) → WishlistChange`**
  - Sem `coverSku`, tira todos os desejos da Publication, inclusive o "qualquer capa". Com ele, tira só aquele.
- **`undo(userId, change) → WishlistChange`**: como o da Collection, sem os desejos atendidos.

### `CatalogService`

Todas as leituras recebem o `userId` de quem está vendo.

**`searchPublications(query, userId) → PublicationPage`**

O `CatalogQuery` ganha:

```
CatalogQuery = {
  …como antes (text, publisherCollection, preSale, pending, page),
  scope: "catalog" | "collection" | "wishlist",   // padrão "catalog"
  owned?: boolean,                                // "Tenho / Não tenho"; só no escopo "catalog"
  sort: "recent" | "title" | "number" | "added",  // "added" só nos escopos pessoais
}
```

Um `owned` ou um `sort: "added"` fora do escopo deles dá `validation_failed`.

- **`catalog`**: a busca de sempre. Com `owned`, um `$lookup` dos itens ativos do usuário em `collection_items`, antes da relevância e da ordem, guarda só as Publications que ele tem (`true`) ou não tem (`false`).
- **`collection`** e **`wishlist`**:
  - A mesma busca, os mesmos filtros e a mesma relevância.
  - Depois vem o `$lookup` dos itens ativos do usuário na lista e um `$unwind`, que faz uma linha por item: duas capas da mesma Publication são duas linhas.
  - A ordem e as páginas valem sobre as linhas, e o `total` conta linhas (itens), não Publications.
  - `added` ordena por `addedAt` decrescente. É o padrão em "Minha coleção"; a Lista de desejos fica com `recent`.
- **Estado de cada cartão:** em todo escopo, depois da consulta da página, uma consulta em cada lista, pelos ids das 24 Publications da página, marca se o usuário tem alguma capa e se quer alguma.

`PublicationSummary` ganha:

```
PublicationSummary = {
  …como antes,
  coverUrl,               // a imagem do cartão: a capa do item nos escopos pessoais ("qualquer capa" mostra a principal)
  coverSku: string | null,  // a capa do item nos escopos pessoais; null no "catalog" e no desejo "qualquer capa"
  owned: boolean,         // o usuário tem alguma capa da Publication
  wanted: boolean,        // o usuário quer alguma capa da Publication (ou qualquer uma)
}
```

Nos escopos pessoais, a mesma Publication pode aparecer duas vezes: a chave do cartão é o `id` mais o `coverSku`.

**`getPublication(id, userId) → PublicationDetail | null`** ganha o estado de cada capa:

```
PublicationDetail = {
  …como antes,
  mainCoverSku: string,      // source.sku
  ownedCovers: string[],     // os SKUs que o usuário tem
  wantedCovers: string[],    // os SKUs que ele quer
  wantsAnyCover: boolean,    // ele quer "qualquer capa"
}
```

**`collectionNeighbors(id, userId)`** devolve os resumos com `owned` e `wanted`, para "Mais da coleção".

**`filterOptions(scope, userId)`**: nos escopos pessoais, só as Publisher Collections das Publications da lista. No `catalog`, como antes.

### Rotas da API

Todas usam o usuário atual. Toda escrita, inclusive o desfazer, devolve a mudança que fez.

| Método e caminho | Entrada | Saída |
|---|---|---|
| `POST /api/collection` | `{ publicationId, coverSku? }` | `CollectionChange` |
| `DELETE /api/collection/:publicationId` | – | `CollectionChange` |
| `DELETE /api/collection/:publicationId/:coverSku` | – | `CollectionChange` |
| `POST /api/collection/undo` | `CollectionChange` | `CollectionChange` |
| `POST /api/wishlist` | `{ publicationId, coverSku: string \| null }` | `WishlistChange` |
| `DELETE /api/wishlist/:publicationId` | – | `WishlistChange` |
| `DELETE /api/wishlist/:publicationId/:coverSku` | – | `WishlistChange` |
| `POST /api/wishlist/undo` | `WishlistChange` | `WishlistChange` |

**Erros novos:**

| Código | Status | Quando | Tradução |
|---|---|---|---|
| `cover_not_found` | 404 | o SKU não é capa daquela Publication | "Esta capa não existe mais nesta publicação." |
| `wish_cover_owned` | 409 | querer uma capa que já tenho, ou "qualquer capa" de uma Publication que já tenho | "Você já tem esta capa." |

Os já existentes `publication_not_found` e `validation_failed` cobrem o resto.

### Páginas

**Cabeçalho:** links para "Publicações", "Minha coleção" e "Lista de desejos", com `aria-current` na página atual.

**`/`: Publicações**
- Parâmetro novo `tenho` (`sim` ou `nao`), lido como os outros: um valor inválido é ignorado.
- Um filtro novo com "Tenho" e "Não tenho", no formulário de filtros.

**`/minha-colecao` e `/lista-de-desejos`**
- A mesma estrutura de "Publicações" (filtros, total, grade, paginação e esqueleto), com o escopo da lista e sem o filtro `tenho`.
- `ordem` aceita também `adicionadas`. O padrão é `adicionadas` em "Minha coleção" e `recentes` na Lista de desejos.
- O total diz "itens", não "publicações".
- **Lista vazia sem busca:** o aviso com o link para "Publicações" (história 41). **Busca sem resultado:** o aviso de sempre, com o link que limpa busca e filtros.

**Cartão**
- A capa e o título continuam sendo o link. Os botões "Tenho" e "Quero" passam a ser irmãos dele, sobre a capa, sempre visíveis, porque um botão dentro de um link é HTML inválido.
- O ícone fica preenchido quando `owned` ou `wanted`.
- O que cada botão faz depende do escopo da lista:

| Escopo | "Tenho" | "Quero" |
|---|---|---|
| `catalog` | sem nenhuma capa: `add` sem capa; com alguma: `remove` sem capa | sem desejo: `add` com `null`; com desejo: `remove` sem capa |
| `collection` | `remove` da capa do cartão | como no `catalog` |
| `wishlist` | `add` da capa do cartão (sem capa no "qualquer capa"): o "comprei" | `remove` do desejo do cartão |

**Página da Publication**
- "Tenho" e "Quero" ao lado do título, junto do "Completar pela loja". "Tenho" vale para a capa principal, e "Quero" para "qualquer capa".
- Cada miniatura de "Capas variantes" ganha os próprios "Tenho" e "Quero".
- O estado vem de `ownedCovers`, `wantedCovers` e `wantsAnyCover`.

**Ações no front**
- Uma mutation do React Query por ação, num hook próprio ao lado do componente (regra "Ações" do CLAUDE.md), chamando a API pelo `ApiClient`.
- **Otimista:** o botão troca de estado no `onMutate` e volta ao anterior se a API falhar, com o toast de erro (história 43). No fim, `router.refresh()` atualiza os dados da página. Em "Minha coleção", é isso que faz o cartão sumir.
- **Toasts:**
  - Marcar não mostra toast: o botão preenchido já diz que deu certo.
  - Tirar mostra "Removida da sua coleção" ou "Removida da lista de desejos".
  - O "comprei" mostra "Movida para sua coleção".
  - Esses três têm o botão "Desfazer", que manda a mudança devolvida para o `undo` da mesma lista e chama `router.refresh()`.

**Textos:** namespaces novos para as duas páginas e para as ações no `pt-BR.json`.

## Decisões técnicas

- **Item por capa, identificada pelo SKU.** O SKU é o que a importação usa para reconhecer cada capa, e ele não muda na assunção. Guardar "principal" ou a posição em `variants` quebraria quando a capa principal chegasse depois.
- **Duas coleções, uma por lista.** A Collection e a Wishlist têm regras e telas diferentes. Uma coleção só, com um campo de tipo, misturaria os índices únicos e as regras.
- **Listas pessoais leem pelo Catalog** ([ADR 0006](../adr/0006-listas-pessoais-leem-pelo-catalog.md)). A busca, os filtros, a relevância e as ordens são os da `CatalogService`, sem cópia da Publication nos itens.
- **Soft delete com documento único por capa.** Tirar e marcar de novo reaproveitam o mesmo documento, o que evita o erro de chave duplicada com apagados (#45). O `addedAt`, separado de `createdAt`, deixa o "Desfazer" devolver o item ao mesmo lugar.
- **O desfazer é do back.** Cada escrita devolve os ids que mudou, e o `undo` da mesma lista os reverte. Refazer as chamadas inversas no front perderia o `addedAt` e obrigaria o front a conhecer as regras. Há um desfazer por lista: a escrita na Collection é a única que mexe nas duas, então é ela que desfaz os desejos atendidos.
- **Usuário único até o login.** Um documento de dono em `users` e uma única função que resolve o usuário atual. Os services recebem o `userId` e não sabem que hoje há um usuário só ([ADR 0001](../adr/0001-catalogo-compartilhado-dados-pessoais-por-usuario.md)).
- **Estado só para a página.** O estado é uma consulta à parte, pelos ids das 24 Publications da página, sem `$lookup`. Só o filtro "Tenho / Não tenho" e os escopos pessoais fazem o `$lookup` na própria busca, porque dependem dele para filtrar e paginar.
- **Sem cache de leitura,** como na spec 0002: as páginas leem o banco a cada visita, e o `router.refresh()` basta para atualizar depois de uma ação.

## Testes

Fixtures mínimas, escritas à mão.

**`CollectionService`** (Mongo em memória):
- `add` sem capa marca a principal; com a capa de uma Variant, marca a Variant.
- A principal e uma Variant da mesma Publication são dois itens; marcar de novo a mesma capa não cria outro.
- `add` tira o desejo daquela capa e o "qualquer capa", mas mantém o desejo por outra capa.
- `remove` sem capa tira todas as capas da Publication; com capa, só aquela.
- `undo` de um `remove` devolve os itens com o `addedAt` antigo, e de um "comprei" tira o item e devolve o desejo.
- `undo` não devolve o desejo de uma capa que o usuário passou a ter, e ignora ids de outro usuário.
- Marcar de novo uma capa tirada restaura o mesmo documento, com `addedAt` novo.
- Depois da assunção da Publication pela capa principal, o item da Variant antiga continua apontando para a mesma capa, agora em `variants`.
- `publication_not_found` para id inválido, inexistente ou apagado; `cover_not_found` para SKU de outra Publication.

**`WishlistService`** (Mongo em memória):
- `add` com `null` é "qualquer capa"; com SKU, uma capa específica.
- Uma capa específica troca o "qualquer capa", e "qualquer capa" troca as específicas, com o que saiu em `removed`.
- Tirar a última capa específica tira a Publication da Wishlist.
- `wish_cover_owned` para uma capa que o usuário tem, e para "qualquer capa" de uma Publication da qual ele tem alguma.
- `remove` sem capa tira todos os desejos da Publication.
- `undo` desfaz `add` e `remove`.
- `publication_not_found` e `cover_not_found` como na Collection.

**`CatalogService`** (Mongo em memória):
- `owned` em `true` e `false` filtra "Publicações", combinado com texto e filtros.
- `owned` e `wanted` em cada resumo, na lista e em "Mais da coleção".
- Escopo `collection`:
  - um cartão por capa, com a imagem da capa do item;
  - `total` conta itens;
  - `added` ordena pelo último adicionado;
  - busca e filtros valem;
  - uma Publication apagada some e volta ao ser restaurada.
- Escopo `wishlist`: "qualquer capa" mostra a principal, com `coverSku` nulo; a ordem padrão é `recent`.
- Itens apagados (tirados) não aparecem.
- Os dados de um usuário não aparecem para outro.
- `owned` ou `added` fora do escopo dão `validation_failed`.
- `getPublication` traz `ownedCovers`, `wantedCovers` e `wantsAnyCover`.
- `filterOptions` nos escopos pessoais só oferece as coleções da lista.

**Playwright:**
- Os testes de Collection e Wishlist rodam num projeto próprio, em série, depois do `chromium` e antes do "catalogo vazio".
- Antes de cada teste, o servidor de apoio limpa a Collection e a Wishlist (`POST /pessoal/vazio`).
- Cenários:
  - "Tenho" no cartão preenche o botão, e a Publication aparece em "Minha coleção".
  - "Tenho" numa capa variante, na página da Publication, faz o cartão de "Minha coleção" mostrar a capa variante.
  - Tirar mostra o toast, e "Desfazer" devolve o item.
  - "Quero" no cartão põe a Publication na Lista de desejos; "Tenho" no cartão da Lista de desejos a move para "Minha coleção".
  - O filtro "Não tenho" esconde o que está na Collection.
  - As duas listas vazias mostram o aviso com o link para "Publicações".
  - Um erro da API mostra o toast de erro e devolve o botão ao estado anterior.

## Fora de escopo

- Login, sessão e mais de um usuário de verdade.
- Compartilhar a Lista de desejos.
- Preço pago, data da compra, estado de conservação, observações e quantidade.
- Garantir as regras de integridade com transações ou travas contra duas abas escrevendo ao mesmo tempo.
- Índices além do único de cada lista, antes de uma medição pedir.
- Saber quais Issues o usuário tem a partir das Publications.
