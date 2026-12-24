# Spec 0001: Importador do Catalog a partir de URLs da Panini

**PRD:** [0001](../prd/0001-importador-panini.md)

> A [spec 0002](0002-navegar-e-buscar-no-catalog.md) muda a coleção `publications` (identidade pelo código-base, `variants`, `publisherCollection`, `source.url` e campos de busca) e as regras de capa variante e reimpressão do importador. Onde as duas divergem, vale a 0002.

## Seams de teste

Nenhuma página nem rota HTTP muda, então não há Playwright nem `api.request()`. São cinco seams:

1. **Intérprete do "Conteúdo original"**: função pura, texto → Issues candidatas mais trechos não interpretados. Teste de unidade com uma tabela de exemplos escritos à mão. Cobre o grosso das regras (PRD, histórias 19–30).
2. **`ImporterService` (plan → execute)**: testado por uma classe filha de teste, `FakeImporterService`, que devolve registros de importação escritos à mão. Usa o Mongo em memória e `createServices(db)`. Cobre: ignorar o que já existe, mesma Issue em duas Publications, pendentes, Series Alias, desnormalização, relatório e falha parcial.
3. **Tradutor de URL da Panini** (`PaniniImporterService.parseUrl`): função estática pura. Cobre os filtros aceitos, ignorados e recusados (PRD, histórias 1–7 e 35–37).
4. **Mapeamento do produto da Panini** (`PaniniImporterService.toRecord`): função estática pura, produto da API → `ImportRecord`. Cobre preço em centavos, rótulos, "Não disponível", pré-venda e `missingFields`, com produtos escritos à mão.
5. **Coleção da editora e assinaturas** (`PaniniImporterService.sourceCollectionQueries`, `sourceCollectionCode` e `isPublication`): funções estáticas puras, com produtos escritos à mão.

O cliente GraphQL da Panini e o CLI são infraestrutura e ficam sem teste (CLAUDE.md, seção Testes); a conversa real com a Panini é verificada à mão.

## Modelo de dados

Três coleções. `series` e `issues` são a fonte da verdade; `issues` e `publications` embutem cópias delas (ADR 0004). Ids são `ObjectId`. Os schemas Zod ficam em `schemas/models` e validam toda escrita. Todo documento tem ainda `createdAt`, `updatedAt` e `deletedAt` (soft delete), preenchidos pelo `BaseRepository`; as tabelas abaixo não os repetem. Índice só existe para unicidade ou para uma consulta que já existe: os de busca entram com o item Navegar e buscar.

### `series`

| Campo | Tipo | Nota |
|---|---|---|
| `_id` | ObjectId | |
| `key` | string | título normalizado + `\|` + ano (ou vazio). **Índice único** |
| `title` | string | como apareceu na primeira vez |
| `startYear` | number \| null | |
| `aliases` | string[] | chaves normalizadas de Series Alias. **Índice multikey**, para a consulta por alias, não único: um índice único trataria todos os arrays vazios como o mesmo valor. Que dois Series não dividam um alias, nem um alias repita a `key` de outra Series, é garantido pelo código de quem cria aliases (item Corrections) |

**Normalização da chave:**
- Unicode NFKC, aspas tipográficas viram `'`, travessões viram `-`.
- Remove os acentos, junta espaços, deixa tudo em minúsculas e tira a pontuação do fim.
- `Batman/Superman: World’s Finest (2022)` → `batman/superman: world's finest|2022`.

Neste PRD nada cria aliases. Eles chegam com o item Corrections, mas o intérprete já os consulta.

### `issues`

| Campo | Tipo | Nota |
|---|---|---|
| `_id` | ObjectId | |
| `number` | string \| null | `null` = Issue sem número |
| `series` | `{ _id, title, startYear }` | cópia da Series |

**Índice único** em `(series._id, number)`: uma Issue por número em cada Series, e uma só Issue sem número.

### `publications`

| Campo | Tipo | Nota |
|---|---|---|
| `_id` | ObjectId | |
| `source` | `{ name: "panini", sku, urlKey, collection: { code, name } \| null, collectionNumber: string \| null }` | **Índice único** em `(source.name, source.sku)`. Define "já existe". `collection` é a coleção da editora, um dado da fonte: não é Series nem a Collection de um usuário |
| `isbn` | string \| null | |
| `title` | string | |
| `pages` | number \| null | |
| `binding` | string \| null | |
| `releaseDate` | string (`AAAA-MM-DD`) \| null | |
| `authors` | string[] | |
| `editorial` | string \| null | ex.: "DC Comics", "Marvel Comics" |
| `isPreSale` | boolean | |
| `coverUrl` | string \| null | endereço da capa no site da Panini; nunca uma cópia |
| `prices` | `[{ cents, currency: "BRL", seenAt }]` | nasce com uma entrada; cresce no item de atualização |
| `contents` | `[{ issueId, number, series: { _id, title, startYear } }]` | cópia das Issues, na ordem do texto, sem repetição. **Índice multikey** em `contents.issueId`, que entra com a primeira consulta das Publications de uma Issue (propagar uma Correction ou navegar) |
| `originalContent` | `{ text: string \| null, unparsed: string[] }` | texto já sem HTML; `null` se não foi lido |
| `pending` | boolean | `unparsed` não vazio **ou** `contents` vazio |
| `missingFields` | string[] | campos que a fonte não entregou |

**Regras de integridade que o código garante:**
- Toda `contents.issueId` existe em `issues`. Por isso, Series e Issues são gravadas antes da Publication.
- As cópias de Series e Issue são iguais à fonte. Neste PRD nada atualiza Series nem Issue, mas o repositório de cada uma fica responsável por propagar mudanças (ADR 0004).

A sinopse nunca é pedida à Panini nem gravada.

## Interfaces

### Camadas (regra registrada no CLAUDE.md)

- `schemas/models`: schemas Zod de `Series`, `Issue` e `Publication`; `schemas/importer`: o `ImportRecord`.
- `repositories`: `BaseRepository<T>`, com `create`, `createMany`, `findById`, `findOne`, `find`, `update`, `upsert` e `softDelete`. Valida com Zod só na escrita; preenche `createdAt`/`updatedAt`; as leituras ignoram os apagados, salvo com `{ withDeleted: true }`; `update` de id inexistente ou apagado lança `NotFoundError`. `findExistingSkus` conta também os apagados: a importação não traz de volta uma Publication apagada.
  - Um repositório por entidade, com os métodos específicos dela:
    - `SeriesRepository.findByKeysOrAliases(keys)`: as Series de todas as chaves do plano numa consulta só, pela `key` ou por `aliases`
    - `PublicationRepository.findExistingSkus(source, skus)`
  - Recebe o `Db` no construtor.
- `services`: o `ImporterService` abstrato e o `PaniniImporterService`.
  - `createServices(db)` monta repositórios e services, e os testes usam essa função.
  - `getServices()` faz o mesmo usando a conexão do app; o CLI usa essa.

### `ImporterService` (abstrata)

A classe base conduz o fluxo; a filha só fala com a fonte.

```
abstract source: string
abstract canHandle(url: URL): boolean
protected abstract fetchRecords(url: URL): Promise<unknown[]>   // fase de busca: toda a conversa com a fonte

plan(url: URL): Promise<ImportPlan>       // busca, valida, separa o que já existe, interpreta
execute(plan: ImportPlan): Promise<ImportReport>   // só grava no banco
```

**Registro de importação** (`ImportRecord`): o que a filha entrega para cada produto. A base o valida com `validate()`.

```
{
  sku, urlKey, title,                       // obrigatórios
  isbn?, sourceCollection?: { code, name }, sourceCollectionNumber?, pages?, binding?,
  releaseDate?, authors[], editorial?, isPreSale, coverUrl?,
  price?: { cents, currency: "BRL" },
  originalContentHtml?,                     // texto bruto da fonte; a base tira o HTML
  missingFields[]                           // campos que a fonte não conseguiu ler
}
```

**`plan(url)`:**
1. Chama `fetchRecords`. Um erro aqui aborta tudo e nada é gravado.
2. Valida cada registro. O que falha vai para `failures` com o código e os campos.
3. Tira duplicatas por SKU e separa os que já existem no Catalog (`existing`).
4. Para os novos, interpreta o "Conteúdo original" e resolve cada Series candidata pela chave ou por um Series Alias:
   - **Encontrou:** usa a Series existente.
   - **Não encontrou e o título parece português:** o trecho (`piece`) vai para `unparsed`.
   - **Não encontrou e não parece português:** a Series vai como nova, a criar no `execute`.

```
ImportPlan = {
  source, url,
  found: number,
  ignoredFilters: [{ param, value }],
  existing: [{ sku, title }],
  toImport: [{ record, originalContent: { text, unparsed[] }, contents: [{ series: { id? , key, title, startYear }, number }], pending }],
  failures: [{ sku?, title?, code, fields? }]
}
```

**`execute(plan)`:**
- Para cada item de `toImport`:
  1. Faz upsert das Series pela chave e das Issues por `(series._id, number)`. As cópias que a Publication embute saem dos documentos gravados, não do plano.
  2. Insere a Publication.
- Erro de chave duplicada no SKU (outra importação gravou antes) conta como `existing`.
- Qualquer outro erro num item vai para `failures`, e os demais itens seguem.

```
ImportReport = {
  created: [{ sku, title }],
  existing: [{ sku, title }],
  pending: [{ sku, title, unparsed[] }],      // subconjunto de created
  preSale: [{ sku, title, releaseDate }],     // subconjunto de created
  missingFields: [{ sku, title, fields[] }],  // subconjunto de created
  failures: [{ sku?, title?, code, fields? }]
}
```

### Intérprete do "Conteúdo original"

Função pura, "Conteúdo original" bruto (HTML, ou ausente) → `{ text, candidates: [{ title, startYear, number, piece }], unparsed: string[] }`. `text` é o texto sem HTML que a Publication guarda (`null` se ausente); `piece` é o trecho de onde a Issue saiu. Ao lado dela, as funções puras que calculam a chave da Series e dizem se um título "parece português" (ver Decisões).

**Limpeza:**
- Tira as tags HTML e decodifica as entidades. Os pedaços de `<span>` se juntam sem espaço, então `84</i></span><span><i>-86` vira `84-86`. Uma linha que começa com a continuação de uma lista de números (`-86`, `/87`, `, 88`) se junta à anterior.
- Troca nbsp por espaço e travessões por `-`.
- Tira os parênteses que envolvem o texto todo e a pontuação sobrando (`;,`, `.` no fim).

**Divisão:**
- Separa os trechos por `;` e por quebra de linha.
- Dentro de um trecho, uma vírgula, ` e `, ` E ` ou ` and ` começa uma Series nova só quando o que vem antes termina num número e o que vem depois não é só número. Assim `Batman (2016) 151, Detective Comics (2016) 1` divide, e `61-63, 66-69`, `Infinity, Inc. 18` e `Batman and Robin (2011) 1` não.

**Formato de um trecho:** `<título> [(<ano>)] [#]<números>`.
- **Ano:** `(AAAA)` logo depois do título. Sem parênteses, um número de 4 dígitos no fim é **número**: `Nightwing Annual 2025`.
- **Números:** valores isolados ou intervalos `a-b`, separados por `,`, `/`, ` e `, ` E ` ou ` and `. Cada número pode vir com `#` (`#1, #3-4`). Zeros à esquerda saem (`01` é `1`).
  - Uma `/` entre números separa; dentro do título, faz parte do nome: `Batman/Superman`.
  - Marcadores de parte `(I)`, `(II)`, `(II,III)` são descartados.
  - Um intervalo invertido ou com mais de 300 números vai para `unparsed`.
- **Sem números:** é uma Issue sem número (`Batman: The World`).
- **Encadernado:** se o trecho tem `TPB`, `HC`, `Vol.`, `Omnibus`, `Deluxe Edition`, `Absolute Edition` ou `Compendium`, vai inteiro para `unparsed`.
- **Fora do formato:** vai para `unparsed`.

### `PaniniImporterService`

**`canHandle(url)`:** o host é `panini.com.br` ou `www.panini.com.br`.

**`static parseUrl(url)`:** devolve um alvo de importação ou lança um erro.
- **Formato:** `{ kind: "path", path, filters, ignored } | { kind: "search", query, filters, ignored }`. Só a API sabe se um caminho é produto ou categoria.
- **Filtros aceitos:** `year`, `month`, `binding_description`, `editorial`, `age_range_description`, `publication_type_description` e `collection`, com valor único ou múltiplo (`attr[0]=…`). Um `attr=…` repetido fica com o último valor, como no site, e um filtro sem valor é ignorado. Também `price=<de>-<até>`, com uma das pontas opcional (`100-`).
- **Ignorados:** `p`, `product_list_order`, `product_list_dir`, `product_list_limit`, `utm_*`, `gclid` e `fbclid`.
- **Qualquer outro parâmetro**, e um `price` fora de `<de>-<até>`: também é ignorado, mas vai para `ignored` (`{ param, value }`), que o plano leva em `ignoredFilters` e o CLI mostra como aviso antes da confirmação. A listagem pode então ter mais do que o site mostra, e quem importa decide.
- **Barra invertida** (o Notion copia o link como markdown: `\?`, `\=`, `\&`): o CLI a tira antes de ler a URL.
- **Barra final:** é removida.
- **Busca sem `q`** e página inicial: `import_url_unsupported`.

**`fetchRecords(url)`:**
1. **Resolve o caminho com `route(url:)`.**
   - Um 301 é seguido: a resposta traz o caminho certo.
   - Produto → filtro por `sku`; categoria → filtro por `category_id` mais os filtros da URL.
   - `null`, página institucional ou um link para fora da loja → `import_page_not_found`.
   - Busca (`/catalogsearch/result/`) → `products(search:)` mais os filtros.
2. **Traduz os filtros.**
   - Valor único vira `{ eq }`, múltiplo vira `{ in }`, e `price` vira `{ from, to }`.
   - `collection` precisa de uma consulta a mais:
     1. Busca na API pelo texto da coleção (a primeira página).
     2. Pega o primeiro produto cuja coleção normalizada seja igual ao texto. Se nenhum bater, busca de novo com uma palavra a menos no fim, até sobrar uma: a busca não acha nada com o número ou o volume do rótulo (`LANTERNA VERDE (2025) N.01`, `A SAGA DO FLASH VOL. 1`), que ficam no fim.
     3. Usa o `collection_code` dele, que são os 5 primeiros caracteres do SKU, e filtra por `collection_code`.
     4. Se nenhum produto bater: `import_source_collection_not_found`.
     - A API só aceita `match` (aproximado) em `collection` e em `collection_code`, sem `in`. Por isso o filtro é `collection_code: { match: <código> }`, a listagem fica só com os SKUs que começam pelo código, e várias coleções (`collection[0]=…&collection[1]=…`) viram uma listagem por código.
   - **Assinaturas não são Publications.** Produtos como "Assinatura Absolute Batman - Bimestral" aparecem na busca e no filtro de coleção. Ficam de fora de toda importação: o `erp_product_type` deles é `subscription`, e, sem os atributos, o SKU é `SUB` + número.
3. **Pagina** com 50 por página até a lista vir vazia, porque não dá para confiar no `total_count`: ele chega a contar um produto que a API não entrega. Uma trava de 200 páginas impede uma listagem sem fim (`import_source_unavailable`).
4. **Recupera atributos que falharam.** Quando `custom_attributesV2` vem `null`, consulta de novo os SKUs da página que falharam, numa consulta só, com o atributo dividido em partes por `filters:` (no máximo 10 aliases por consulta), e junta as partes que voltarem.
   - **As partes** cobrem todos os atributos pelas flags do `AttributeFilterInput` (`used_in_product_listing`, `is_searchable`, `is_visible_on_front`…), menos a metade que tem a sinopse (`description`), que nunca é pedida, e o `ratings_summary`, que é quem a faz falhar. São 9.
   - **Só a parte com o atributo problemático falha.** Alguns atributos não se separam: `isbn` e `number` andam com o atributo que quebra a sua parte, e `author` com `product_contains`. Quando essa parte falha, eles faltam.
   - **Uma parte que falha é subdividida** pela próxima flag que ela ainda não fixa (`is_filterable`, `is_wysiwyg_enabled`, `is_visible_in_advanced_search`…), uma metade com a flag `true` e a outra com `false`, e a metade que falha de novo é dividida outra vez. Assim só fica de fora o grupo do atributo quebrado. Cada consulta leva até 10 metades de um SKU, com um teto de 20 consultas por produto (#50).
   - **A página do produto é o último recurso.** Se depois disso ainda faltarem autores, "Conteúdo original" ou capa, o importador lê a página do produto (`url`): os autores e o conteúdo na tabela de detalhes, pelo rótulo (`td[data-th]`), e a capa na primeira imagem do JSON-LD, a mesma URL que a API dá. O que vier sai de `missingFields`. A sinopse, que também está na página, não é lida. Se a página falhar ou mudar de layout, o campo continua faltando (#50).
   - **O que ainda faltar vai para `missingFields`.** Se alguma parte falhou, falta todo campo de que algum atributo não voltou (a coleção precisa do código). Se todas voltaram, falta só o ilegível, como na consulta normal: um produto sem ISBN não tem ISBN a faltar.
   - **A recuperação é um esforço a mais.** Se a própria consulta falhar, os produtos seguem com os campos em `missingFields`, como seguiriam sem ela.
5. **Mapeia** para `ImportRecord`:

| `ImportRecord` | Panini |
|---|---|
| `sku`, `urlKey`, `title` | `sku`, `url_key`, `name` |
| `isbn` | `isbn` |
| `sourceCollection` | `collection_code` + `collection` |
| `sourceCollectionNumber` | `number` |
| `pages` | `pages` (inteiro) |
| `binding` | `binding_description` (rótulo; "Não disponível" vira ausente) |
| `releaseDate` | `release_date` |
| `authors` | `author` (rótulos) |
| `editorial` | `editorial` (rótulo) |
| `isPreSale` | `is_pre_sale = "1"` ou `erp_product_type = "pre_sale"` |
| `coverUrl` | `cloudimage_base_image_full` |
| `price` | `price_range.minimum_price.regular_price` × 100, arredondado |
| `originalContentHtml` | `product_contains` |

### CLI

`pnpm catalog:import <url> [--yes]`. O nome não pode ser `pnpm import`, porque esse é um comando do próprio pnpm. Roda com `tsx` e lê o `.env` com `--env-file`.

1. Escolhe, entre os importadores de `getServices()`, o primeiro cujo `canHandle` aceite a URL. Nenhum aceitou: `import_url_unsupported`.
2. Chama `plan` e mostra: encontradas, já existentes, a importar e falhas de validação.
3. Pede confirmação, a menos que haja `--yes`. Sem nada a importar, só avisa e sai.
4. Chama `execute` e imprime o relatório.

| Situação | Saída |
|---|---|
| Sucesso | 0 |
| Cancelado na confirmação, ou nada a importar | 0, com "nada foi gravado" |
| `AppError` | 1, com a tradução do `code` |
| Outro erro | 1, como `internal_error`; o erro completo vai para o log |

**Textos:** em português, no próprio comando. Só os erros vêm do `pt-BR.json` (`Errors`), pelo `code`, com o `createTranslator` do next-intl.

### Códigos de erro novos (`ErrorCode` e `Errors`)

| Código | Status | Quando |
|---|---|---|
| `import_url_unsupported` | 400 | nenhum importador aceita a URL, a URL é inválida, ou ela não é de produto, categoria nem busca (página inicial, busca sem `q`) |
| `import_page_not_found` | 404 | a página não existe na fonte, ou aponta para fora da loja |
| `import_source_collection_not_found` | 404 | nenhum produto bate com o texto da coleção |
| `import_source_unavailable` | 503 | a fonte falhou depois das novas tentativas, ou devolveu erro do GraphQL. Erro só em `custom_attributesV2` não conta: os campos vão para `missingFields` |

### Rotas e páginas

Nenhuma.

## Decisões técnicas

- **Herança com *template method*.** A base `ImporterService` é dona do fluxo, e cada fonte é uma classe filha que só busca e mapeia. Uma editora nova é uma classe a mais. Composição (um importador concreto que recebe uma fonte) seria um pouco mais fácil de testar, mas a parte que muda entre fontes é uma só, e a hierarquia segue o estilo de classes do projeto.
- **Repository e Service são camadas separadas.** O repositório sabe *como* guardar; o service sabe *o que* o app faz. O `BaseRepository<T>` padroniza o CRUD, e cada entidade só muda tipos e acrescenta consultas próprias.
- **"Já existe" é decidido pelo SKU.** Ele está em 100% dos produtos e sempre vem legível; o ISBN às vezes falta ou falha.
- **Desnormalização por referência estendida (ADR 0004).** Ler uma Publication com as suas Issues não exige `$lookup`.
- **Duas fases.** Todas as chamadas à Panini acontecem no `plan`, e o `execute` só fala com o banco. Uma falha da Panini nunca deixa uma importação gravada pela metade.
- **Sem transação.** A ordem de gravação (Series, depois Issues, depois Publication) e os upserts idempotentes garantem que nenhuma Publication aponte para uma Issue inexistente. No pior caso, sobra uma Series ou Issue sem Publication, o que não causa problema, e rodar de novo completa o resto. Também evita exigir um replica set no Mongo de teste.
- **Series Alias e "parece português".** Um título sem Series nem alias conhecido que tenha acento, `ç`, ou alguma das palavras `do`, `da`, `dos`, `das`, `de`, `no`, `na`, `nos`, `nas`, `os`, `as`, `e` (só minúsculo: maiúsculo e sozinho é letra de sigla ou de nome, como `S.T.R.I.P.E.` e `Mister E`), `em`, `por`, `para` ou `com` não cria Series: o trecho vira `unparsed`. Um falso positivo só deixa a Publication pendente, que é o lado seguro do erro.
- **Annual é Series própria.** `Detective Comics Annual (2012)` é uma Series. O número é texto.
- **Cortesia com a Panini.**
  - Requisições uma de cada vez, 50 produtos por página e pausa de 500 ms entre páginas.
  - User-Agent `society-comics-importer`.
  - Até 2 novas tentativas, com 1 s e depois 3 s de espera, para erro de rede ou 5xx.
  - Erro do GraphQL não é repetido.
- **Preço em centavos inteiros**, para não ter erro de arredondamento de float.
- **O server devolve códigos, o CLI escreve os textos.** Os erros saem traduzidos do `Errors`, como na web; o resto do texto fica no comando.
- **Biome.**
  - `@/server/repositories` entra nas importações proibidas para `app/`, `components/` e `cli/`.
  - `@/server/db` entra nas proibidas para `cli/`.
  - `src/server` não pode importar `@/cli`.
- **Nova dependência de desenvolvimento:** `tsx`. Nenhuma variável de ambiente nova.

## Testes

Fixtures mínimas, escritas à mão, sem copiar dados da Panini.

**Intérprete do "Conteúdo original"** (tabela de exemplos):

| Entrada | Issues esperadas | `unparsed` |
|---|---|---|
| `Batman (2016) 45-50` | Batman (2016) #45 … #50 | – |
| `Batman (2016) 61-63, 66-69` | #61–63, #66–69 | – |
| `Batman (2016) 45; DC Nation (2018) 0` | Batman (2016) #45, DC Nation (2018) #0 | – |
| `Detective Comics (1938) 766-767/769-770; Batgirl (2000) 24/27` | Detective Comics (1938) #766, #767, #769, #770; Batgirl (2000) #24, #27 | – |
| `Teen Titans Go! (2013) 7 e 8` | #7, #8 | – |
| `Batman (2016) 151, Detective Comics (2016) 1082 (I) E 1083 (I)` | Batman #151; Detective #1082, #1083 | – |
| `Wonder Woman (2016) 770 (II)-779 (II)` | #770 … #779 | – |
| `Green Lantern (2023) 32-33/600 (II,III)` | #32, #33, #600 | – |
| `Nightwing (2016) 125-129; Nightwing Annual 2025` | Nightwing (2016) #125–129; Nightwing Annual #2025 | – |
| `Detective Comics Annual (2012) 1` | Detective Comics Annual (2012) #1 | – |
| `Starman (1994) #17-19` | #17, #18, #19 | – |
| `Batman (2016) #1, #3-4` | #1, #3, #4 | – |
| `Showcase 95 (1995) 12` | Showcase 95 (1995) #12 | – |
| `Waller vs. Wildstorm #1-4` | Waller vs. Wildstorm (sem ano) #1 … #4 | – |
| `Infinity, Inc. 18-19;, Infinity, Inc. Annual 1` | Infinity, Inc. #18, #19; Infinity, Inc. Annual #1 | – |
| `Batman/Superman: World’s Finest (2022) 49` | Batman/Superman: World's Finest (2022) #49 | – |
| `Batman and Robin (2011) 1` | Batman and Robin (2011) #1 | – |
| `Batman: The World` | Batman: The World, sem número | – |
| `<p><i>Nightwing (2019) 84</i></p><span><i>-86</i></span>` | #84, #85, #86 | – |
| `(Action Comics (1938) 686; Superman (1987) 21)` | Action Comics #686; Superman #21 | – |
| `Wayne Family Adventures TPB 1` | – | o trecho |
| `Batman (2016) 1; Batman Vol. 3` | Batman (2016) #1 | `Batman Vol. 3` |
| `Batman (2016) 50-10` | – | o trecho |
| `Batman (2016) 1-301` | – | o trecho |
| `Batman (2016; Superman (1987) 21` | Superman (1987) #21 | `Batman (2016` |
| vazio / `null` | – | – |

Chave da Series: `Batman/Superman: World’s Finest` (2022) → `batman/superman: world's finest|2022`; `  Teen   Titans GO! ` (2013) → `teen titans go|2013`; `Caçador de Marte` sem ano → `cacador de marte|`.

"Parece português": `As Aventuras Do Superman (1987)` e `Absolute Caçador De Marte (2025)` dão sim; `Batman: The World`, `Teen Titans Go! (2013)`, `Stars and S.T.R.I.P.E.` e `Mister E` dão não.

**`ImporterService`** (com `FakeImporterService` e o Mongo em memória):
- Importar registros novos cria Publications, Series e Issues, com as cópias embutidas iguais à fonte.
- Duas Publications que citam a mesma Issue apontam para a mesma Issue, e a Series não se duplica.
- Um SKU que já está no Catalog fica em `existing` e não é alterado.
- Um SKU repetido no mesmo `fetchRecords` é importado uma vez só.
- Um "Conteúdo original" com trecho não interpretado, vazio ou ausente gera uma Publication `pending`, com os trechos no relatório.
- Um título que parece português, sem Series conhecida, fica `unparsed`. Com uma Series Alias cadastrada no banco, resolve para a Series certa.
- Um registro inválido (sem `title`, por exemplo) vai para `failures`, e os outros são importados.
- Um erro em `fetchRecords` faz o `plan` lançar o erro, e nada é gravado.
- `missingFields` e `isPreSale` aparecem no relatório.
- O preço é gravado como a primeira entrada de `prices`, com `seenAt`.

**`PaniniImporterService.parseUrl`:**
- URL de produto, com e sem `utm_*` e barra final.
- Caminho de categoria e subcategoria.
- Busca com `q`.
- Filtros de valor único e múltiplo, e `price`.
- `p` e os parâmetros de ordenação são ignorados.
- `author` é ignorado e listado em `ignored`, e os outros filtros continuam valendo.

**`PaniniImporterService.sourceCollectionQueries`**: `LANTERNA VERDE (2025) N.01` → o nome inteiro, `LANTERNA VERDE (2025)`, `LANTERNA VERDE`, `LANTERNA`.

**`PaniniImporterService.sourceCollectionCode`** (produtos escritos à mão): o código vem do primeiro produto da coleção, ignorando produtos sem atributos, de outra coleção ou de assinatura; o texto se compara sem caixa, acentos, espaços repetidos, tipografia nem pontuação do fim (a mesma comparação da chave da Series); sem produto da coleção, não há código.

**`PaniniImporterService.isPublication`**: assinatura pelo `erp_product_type` ou, sem atributos, pelo SKU `SUB` + número não é Publication; produto comum, em pré-venda, sem atributos ou de uma coleção cujo código começa com `SUB` é.

**`PaniniImporterService.toRecord`** (produtos escritos à mão):
- Produto completo: todos os campos da tabela de mapeamento, com o preço em centavos (`199.9` → `19990`).
- Encadernação "Não disponível" vira ausente.
- Pré-venda por `is_pre_sale = "1"` ou por `erp_product_type = "pre_sale"`.
- `custom_attributesV2` nulo: todos os campos que ele traria vão para `missingFields`.
- `custom_attributesV2` nulo com atributos recuperados em partes: os campos vêm das partes. Com uma parte falhando, vai para `missingFields` todo campo de que algum atributo não voltou; com todas de volta, só o ilegível.
- Atributo ilegível (`pages` não positivo, `release_date` fora de `AAAA-MM-DD`) vai para `missingFields`; data com horário é aceita.

## Fora de escopo

- Corrections, criar Series Alias e fundir Series (item 4 do roadmap).
- Atualizar Publications já importadas, inclusive histórico de preço e datas de pré-venda (item 7).
- Ler a página HTML do produto como plano B para atributos que a API não entrega.
- Rotas HTTP e páginas para importar.
- Guardar que uma Issue aparece só em parte numa Publication.
- Ligar uma reimpressão à Publication original.
