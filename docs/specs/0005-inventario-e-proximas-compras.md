# Spec 0005: Inventário e próximas compras

**PRD:** [0005](../prd/0005-inventario-e-proximas-compras.md)

## Seams de teste

São quatro seams.

1. **Services de escrita**, montados por `createServices(db)` sobre o Mongo em memória:
   - o `CollectionService` cobre o item a caminho, a chegada, a pré-venda e a sugestão de acompanhar;
   - o `FollowService` (novo) cobre acompanhar, "Todas que faltam" e "Só as próximas", e deixar de acompanhar;
   - o importador cobre os desejos que ele cria para quem acompanha a coleção da editora de uma Publication nova.
2. **`CatalogService`**, que só lê, com o Mongo em memória: o filtro "A caminho", a próxima compra, o estado "a caminho" e "acompanhada" nos cartões e na página, e as coleções acompanhadas no filtro da Lista de desejos.
3. **Rotas Hono via `api.request()`**, só para conferir que as rotas novas exigem estar logado (401 sem sessão), como as rotas pessoais de hoje.
4. **Playwright**: o que a pessoa vê. Cobre o Modo compra (ligar, a faixa, marcar a caminho, desligar), "Chegou" com "Desfazer", o filtro "A caminho", acompanhar uma coleção e a próxima compra. Não repete cada regra dos seams 1 e 2.

## Modelo de dados

### `collection_items` (muda)

| Campo | Tipo | Nota |
|---|---|---|
| `onOrder` | boolean | a capa foi comprada e ainda não chegou (On Order). Um documento sem o campo conta como `false` |

- Sem migração: os itens de hoje não têm o campo e continuam "Tenho". Toda consulta que separa os itens a caminho filtra por `onOrder: true`, nunca por `false`, para que os documentos sem o campo fiquem do lado certo.
- Não entra `arrivedAt`: no Mongo, `{ arrivedAt: null }` também acha os documentos sem o campo, e todos os itens de hoje virariam "a caminho". A data da chegada fica fora do PRD.
- Marcar de novo um item tirado (restaurar) grava o `onOrder` da nova marcação.
- Mudar o `onOrder` não mexe no `addedAt`: a chegada não muda a ordem "adicionadas por último" (PRD, história 14).

### `followed_collections` (nova)

Uma Publisher Collection que um User acompanha (Followed Collection).

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | ObjectId | quem acompanha |
| `code` | string | o `publisherCollection.code` das Publications |
| `name` | string | o nome da coleção, copiado (ADR 0004), para a tela não precisar ler uma Publication |
| `followedAt` | Date | quando passou a acompanhar |

- **Índice único** em `(userId, code)`, contando os apagados. Deixar de acompanhar faz soft delete, e acompanhar de novo restaura o mesmo documento, com `followedAt` novo.
- **Índice** em `code`, para o importador achar quem acompanha a coleção de uma Publication nova.
- O `name` não é propagado: as Publications de uma coleção têm o mesmo nome na fonte, e uma mudança de nome não está prevista. Se acontecer, a cópia fica com o nome antigo até a pessoa acompanhar de novo.

### Sem lista de recusados

Os números que a pessoa tirou da Lista de desejos não ficam guardados. O importador só cria desejos para Publications **novas**, então um desejo tirado nunca volta sozinho (PRD, história 25). Ele só volta se a pessoa deixar de acompanhar e acompanhar de novo com "Todas que faltam", o que é uma ação dela.

### Regras de integridade

Quem garante são os services. O banco só garante a unicidade.

- **Pré-venda:** um item criado numa Publication com `isPreSale` é sempre a caminho, qualquer que seja o pedido.
- **Desejo atendido:** marcar a caminho atende o desejo como marcar "Tenho" (spec 0003): tira o desejo da capa e o "qualquer capa".
- **Acompanhar não duplica desejos:** a Publication que a pessoa tem (inclusive a caminho) ou já deseja, por qualquer capa, não ganha desejo novo.
- **Desejos de uma coleção acompanhada são desejos comuns:** tirar, desfazer e as regras da spec 0003 valem igual. Deixar de acompanhar não toca neles.

## Interfaces

### `CollectionService` (muda)

```
CollectionChange = {
  …como antes (added, removed, removedWishes),
  suggestFollow?: { code, name },   // ver "Sugestão de acompanhar"
}
```

- **`add(userId, publicationId, coverSku?, onOrder = false) → CollectionChange`**
  - O item novo (ou restaurado) fica com `onOrder` verdadeiro se o pedido disser, ou se a Publication está em pré-venda.
  - Um item que já estava ativo não muda: nem o estado, nem o `addedAt`.
- **`setOnOrder(userId, publicationId, coverSku, onOrder) → OnOrderChange`**
  - É "Chegou" (`false`) e a troca entre "Tenho" e "A caminho" na página da Publication.
  - `OnOrderChange = { previous: boolean | null, suggestFollow?: { code, name } }`. O "Desfazer" repete a chamada com o `previous`.
  - Um item que não está ativo (saiu da coleção em outro aparelho) não muda nada e devolve `previous: null`: o front só atualiza a página (PRD, história 37).
  - Pedir o estado que o item já tem não muda nada e devolve o mesmo `previous`.
- `remove` e `undo` não mudam. O desfazer de uma marcação apaga o item, qualquer que seja o estado.

**Sugestão de acompanhar:** `add` e `setOnOrder` devolvem `suggestFollow` quando três coisas valem juntas:
- a Publication tem coleção da editora com número;
- o User não a acompanha;
- depois da escrita, ele tem itens ativos de pelo menos duas Publications dela.

`setOnOrder` só sugere ao marcar a chegada ou a caminho, e nunca quando devolve `previous: null`.

### `FollowService` (novo)

Recebe os repositórios de `followed_collections`, Publication, `collection_items` e `wishlist_items`, e o `WishlistService`, para criar os desejos com as regras dele. Fica em `Services.follows`.

- **`follow(userId, code, scope: "all" | "next") → { wishesAdded: number }`**
  - Uma coleção que nenhuma Publication não apagada tem dá `publisher_collection_not_found`.
  - Grava (ou restaura) o `followed_collections`, com o nome copiado de uma Publication da coleção.
  - Cria um desejo "qualquer capa" para cada Publication da coleção que a pessoa não tem, nem a caminho, e não deseja.
  - Com `scope: "next"`, só as que têm `search.number` maior que o maior número entre as Publications da coleção que a pessoa tem (inclusive a caminho). Sem nenhuma, vale como `"all"`.
  - Uma coleção sem nenhuma Publication numerada só aceita `"all"`. Com `"next"`, dá `validation_failed`.
  - Acompanhar de novo uma coleção que a pessoa já acompanha não muda nada e devolve `wishesAdded: 0`.
- **`unfollow(userId, code) → { ok: true }`**
  - Soft delete do `followed_collections`. Os desejos ficam.
  - Deixar de acompanhar o que a pessoa não acompanha não dá erro.
- **`isFollowing(userId, code) → boolean`**: para o botão do topo de "Publicações".
- **`wishNewPublications(publications) → void`**: chamada pelo importador (ver abaixo).

### Importador (muda)

Depois de criar as Publications, a importação passa as novas que têm coleção da editora a `FollowService.wishNewPublications`. Para cada User que acompanha a coleção de uma delas, ela cria um desejo "qualquer capa". Uma Publication nova não está na Collection de ninguém, então as regras da Wishlist sempre deixam.

- Uma falha ao criar desejos é logada e não derruba a importação: a Publication já foi gravada, e o relatório segue o mesmo.
- **Brecha aceita:** uma Publication que ganha a coleção da editora depois de criada (pelo Backfill, ou por uma Correction no futuro) não gera desejos. A assunção pela capa principal não cria Publication, então também não gera.

### `CatalogService` (muda)

**`searchPublications(query, userId)`**: o `CatalogQuery` ganha:

```
CatalogQuery = {
  …como antes,
  onOrder?: true,        // só no escopo "collection": os itens a caminho
  nextPurchase?: true,   // só no escopo "wishlist": a próxima compra
}
```

Fora do escopo deles, os dois dão `validation_failed`.

- **`onOrder`:** nos itens de "Minha coleção" (uma linha por capa), só os com `onOrder: true`.
- **`nextPurchase`:**
  - É calculada sobre a Lista de desejos inteira, sem a busca e os filtros.
  - Para cada Publisher Collection com desejos, acompanhada ou não, a próxima compra é o desejo de menor `search.number`. Os desejos sem coleção ou sem número ficam de fora.
  - Depois, a busca, os filtros e a ordem valem sobre essas linhas, como nas outras listas. Buscar só escolhe quais coleções aparecem, sem mudar qual é a próxima compra de cada uma.
  - Sem nenhum desejo numerado, a lista vem vazia, com o aviso de busca sem resultado. (A primeira versão valia só para as coleções acompanhadas, com um aviso próprio; mudou na #97.)

`PublicationSummary` ganha `onOrder: boolean`: a pessoa tem capas da Publication e todas estão a caminho. Nos escopos pessoais, é o estado da capa daquela linha.

**`getPublication(id, userId)`**: `PublicationDetail` ganha:

```
PublicationDetail = {
  …como antes,
  onOrderCovers: string[],   // os SKUs a caminho (também estão em ownedCovers)
  followed: boolean,         // a pessoa acompanha a coleção da editora da Publication
}
```

**`collectionNeighbors(id, userId)`** passa a dizer também se a coleção é acompanhada, para o botão de "Mais de {coleção}".

**`filterOptions(scope, userId)`**: na Lista de desejos, cada Publisher Collection traz `followed: boolean`, e as acompanhadas vêm primeiro, num grupo "Acompanhadas". Com `userId` nulo, todas vêm com `false`.

### Rotas da API

Todas exigem estar logado (`unauthenticated`, 401).

| Método e caminho | Entrada | Saída |
|---|---|---|
| `POST /api/collection` | `{ publicationId, coverSku?, onOrder? }` | `CollectionChange` |
| `PUT /api/collection/:publicationId/:coverSku/state` | `{ onOrder: boolean }` | `OnOrderChange` |
| `POST /api/followed-collections` | `{ code, scope: "all" \| "next" }` | `{ wishesAdded }` |
| `DELETE /api/followed-collections/:code` | – | `{ ok: true }` |

**Erros novos:**

| Código | Status | Quando | Tradução |
|---|---|---|---|
| `publisher_collection_not_found` | 404 | acompanhar uma coleção que nenhuma Publication tem | "Esta coleção da editora não existe mais." |

### Páginas

- **Modo compra:**
  - Fica num cookie do aparelho, `sc_purchase_mode`, sem `httpOnly`, ligado e desligado pelo front. Vale até a pessoa desligar.
  - O server lê o cookie e já renderiza a faixa e o botão "Tenho" no modo certo, sem piscar.
  - O interruptor fica no menu do User. A faixa fica abaixo do cabeçalho, com "Desligar".
  - O Visitor não vê nada disso.
- **Botão "Tenho"** (cartões e página da Publication):
  - Com o modo ligado, o botão desligado mostra o ícone `Truck`, tem a dica "Comprei, está a caminho" e cria o item com `onOrder`.
  - Ligado, o botão tira da coleção, com qualquer estado.
  - Uma Publication cujas capas estão todas a caminho mostra o botão ligado com o ícone `Truck`.
- **"Minha coleção":**
  - O cartão de um item a caminho ganha o selo "A caminho" e o botão "Chegou", que chama `setOnOrder(false)`, com "Desfazer" no toast.
  - Entra o filtro "A caminho" (`a-caminho=sim`).
- **Página da Publication:**
  - Cada capa que a pessoa tem ganha a troca entre "Tenho" e "A caminho".
  - Uma capa a caminho tem "Chegou".
  - "Mais de {coleção}" ganha "Acompanhar coleção" ou "Deixar de acompanhar".
- **"Publicações":** com o filtro "Coleção da editora" escolhido, o topo mostra "Acompanhar coleção" ou "Deixar de acompanhar".
- **Acompanhar:**
  - Abre a escolha entre "Todas que faltam" e "Só as próximas". Numa coleção sem números, só existe a primeira.
  - O toast diz quantos números entraram na Lista de desejos.
- **Lista de desejos:**
  - Entra o filtro "Próxima compra" (`proxima-compra=sim`).
  - No filtro "Coleção da editora", as acompanhadas aparecem primeiro, no grupo "Acompanhadas".
- **Toasts:**
  - O "comprei" com o modo ligado diz "Movida para sua coleção, a caminho".
  - Um `suggestFollow` na resposta põe no toast a pergunta "Acompanhar {coleção}?", com o botão "Acompanhar", que abre a mesma escolha.

**Ações do front:** cada ação nova (marcar a caminho, "Chegou", a troca, acompanhar e deixar de acompanhar) é um hook com mutation do React Query, pelo `ApiClient`, com o toast e o `router.refresh()`, como as de hoje.

**Componentes:** o design system ganha o selo "A caminho", a faixa do Modo compra, o interruptor no menu e a escolha de acompanhar. Cada um entra no documento junto com o componente.

## Decisões técnicas

- **`onOrder` booleano, sem migração.** Um campo ausente vale `false`, e as consultas filtram por `true`. Uma data de chegada pediria migrar todos os itens de hoje e não é usada.
- **"Chegou" e a troca são a mesma escrita, que é o próprio desfazer.** `setOnOrder` devolve o estado anterior, e o "Desfazer" repete a chamada com ele. Não precisa de um tipo de mudança novo no `undo`.
- **A pré-venda é decidida no server.** O front não precisa saber da regra, e uma chamada direta à API não fura a regra.
- **Os números de uma coleção acompanhada viram desejos de verdade, e não uma lista calculada.** A Lista de desejos continua sendo o único lugar do "o que eu quero", e tirar um número é tirar um desejo, sem lista de exceções. O custo é o importador escrever desejos ao criar uma Publication.
- **Sem lista de recusados.** Como o importador só deseja Publications novas, um desejo tirado não volta sozinho.
- **O Modo compra num cookie, e não no `localStorage`.** O server já renderiza a tela no modo certo, sem piscar. O cabeçalho já depende da requisição, por causa da sessão.
- **A próxima compra antes da busca.** Ela é o desejo de menor número da coleção inteira. A busca só filtra quais coleções aparecem, e não muda a resposta.
- **A sugestão de acompanhar vem do server**, junto com a escrita que a provoca, para o front não precisar de uma segunda leitura.

## Testes

**Services de escrita:**
- `add` com `onOrder` cria o item a caminho; sem ele, "Tenho"; numa pré-venda, sempre a caminho. Um item já ativo não muda de estado.
- Marcar a caminho uma capa desejada tira o desejo, e o "comprei" a caminho também.
- `setOnOrder`:
  - devolve o anterior, e repetir com ele desfaz;
  - não mexe no `addedAt`;
  - num item que saiu da coleção, devolve `previous: null` sem mudar nada.
- A sugestão de acompanhar vem com duas Publications da coleção, e não vem:
  - com uma só;
  - numa coleção acompanhada;
  - numa coleção sem número.
- `follow`:
  - `"all"` deseja o que falta, sem duplicar desejo nem desejar o que a pessoa tem ou tem a caminho;
  - `"next"` deseja só acima do maior número que a pessoa tem;
  - acompanhar de novo devolve 0;
  - código inexistente dá `publisher_collection_not_found`;
  - `"next"` numa coleção sem números dá `validation_failed`.
- `unfollow` mantém os desejos.
- Importar uma Publication nova de uma coleção acompanhada a põe na Lista de desejos de quem acompanha, e não na de quem deixou de acompanhar.

**`CatalogService`:**
- O filtro "A caminho" mostra só os itens a caminho.
- `onOrder` nos cartões: todas as capas a caminho dá `true`, e uma que chegou dá `false`.
- `onOrderCovers` e `followed` na página.
- A próxima compra:
  - é o desejo de menor número de cada coleção, acompanhada ou não;
  - ignora os desejos sem coleção ou sem número;
  - pula um número tirado da Lista de desejos;
  - a busca escolhe as coleções sem mudar a resposta.
- As acompanhadas vêm primeiro no filtro da Lista de desejos.

**Rotas:** as quatro rotas novas dão 401 sem sessão.

**Playwright:**
- Ligar o Modo compra, ver a faixa, marcar duas Publications, que aparecem em "Minha coleção" com "A caminho", e desligar.
- "Chegou" com "Desfazer".
- O filtro "A caminho".
- Acompanhar uma coleção com "Só as próximas" e ver a próxima compra.
- A sugestão de acompanhar no toast.

## Fora de escopo

- A data da chegada e qualquer histórico do item.
- Desejos para Publications que ganham a coleção da editora depois de criadas (Backfill, Correction).
- Propagar uma mudança de nome da coleção da editora para `followed_collections`.
- Uma página das coleções acompanhadas.
