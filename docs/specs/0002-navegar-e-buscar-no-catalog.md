# Spec 0002: Navegar e buscar no Catalog

**PRD:** [0002](../prd/0002-navegar-e-buscar-no-catalog.md)

## Seams de teste

São quatro seams. As páginas só leem, e pela ADR 0003 um Server Component chama o service direto, sem passar pela API. Por isso não há rota Hono nem `api.request()`.

1. **`ImporterService` (plan → execute)**: já existe, com a `FakeImporterService` e o Mongo em memória. Cobre as regras de Variant e reimpressão (PRD, histórias 1–9).
2. **`PaniniImporterService.toRecord`**: já existe, é função pura. Cobre o código-base, o tipo do produto e o título sem o sufixo de capa variante.
3. **`CatalogService`**: novo, montado por `createServices(db)` sobre o Mongo em memória. Cobre busca, filtros, ordem, páginas, a linha "Contém" e o detalhe da Publication (histórias 14–42).
4. **Playwright**: confere o que a pessoa vê nas duas páginas. Os testes não repetem cada regra do seam 3: verificam que as telas mostram o resultado e se encadeiam, que o endereço guarda o estado, e cobrem os vazios, os erros e as telas de celular e tablet.
   - **Banco:** um Mongo em memória com Publications inventadas, escritas à mão (ver Decisões técnicas).

## Modelo de dados

Muda só a coleção `publications`. `series` e `issues` continuam como na spec 0001.

**Antes de importar de novo**, as coleções `publications`, `issues` e `series` do banco de desenvolvimento são apagadas. Não há script de migração: eram 4 Publications de teste.

### `publications`

Campos que mudam ou entram. Os demais seguem a spec 0001.

| Campo | Tipo | Nota |
|---|---|---|
| `source` | `{ name, code, sku, kind, url }` | O produto da loja que forneceu os dados. **Índice único** em `(source.name, source.code)`, que substitui o de `(source.name, source.sku)` e define "já existe" |
| `source.code` | string | código-base: o SKU sem sufixo de capa variante ou de reimpressão (`ABATM007` para `ABATM007V2`) |
| `source.sku` | string | o SKU do produto que forneceu os dados: o da capa principal, ou o de uma Variant ou reimpressão enquanto a principal não é conhecida |
| `source.kind` | `"regular" \| "variant" \| "reprint"` | o tipo do produto que forneceu os dados. A classe base não sabe ler SKU, e é por ele que sabe que os dados vêm de uma Variant |
| `source.url` | string | endereço do produto na loja, completo. Substitui `urlKey`, para o front montar o link sem conhecer a fonte |
| `publisherCollection` | `{ code, name, number: string \| null } \| null` | Publisher Collection. Substitui `source.collection` e `source.collectionNumber` |
| `isbn` | string \| null | só o da capa principal |
| `coverUrl` | string \| null | a capa principal |
| `variants` | `[{ sku, coverUrl: string \| null }]` | as outras capas, na ordem em que chegaram. Nunca repete um SKU nem contém `source.sku` |
| `search` | `{ title: string, terms: string[] }` | campos de busca derivados (ver abaixo). **Índice multikey** em `search.terms` |

**Índices novos:**
- multikey em `search.terms`, para a busca;
- multikey em `contents.issueId`, previsto na spec 0001, que entra agora com a busca por Issue.

Ordenação e filtros não ganham índice: com alguns milhares de documentos, a varredura é barata. Um índice entra quando uma consulta medida pedir.

### Campos de busca

- `search.title`: as palavras do título, normalizadas por `TextUtils.toSearchWords` (comparáveis e sem pontuação) e separadas por espaço: `Batman: Ano Um` dá `batman ano um`.
- `search.collection` e `search.number`, para a ordem `number`: o nome da Publisher Collection normalizado como o título (sem coleção, o próprio título, para a Publication ficar entre as coleções como se fosse a única da sua) e o número dela como inteiro (`null` sem número ou se não é um).
- `search.terms`: as palavras normalizadas, sem repetição, do título, do nome e do número da Publisher Collection, dos autores e dos títulos das Series em `contents`, mais o ISBN. O número entra porque saiu do título: `absolute batman 3` acha a nº 3.
- **Quem calcula:** o `PublicationRepository`, a cada `create` e `update` (pelo gancho `derive` do `BaseRepository`) e quando a capa principal assume a Publication (`replaceSource`), a partir dos campos do próprio documento. Quem chama nunca os informa, e uma Correction que mude o título os recalcula sozinha. Como dependem do documento inteiro, o `update` com campos derivados só grava se o documento não mudou desde a leitura (`updatedAt`); se mudou, relê e recalcula.
- **Series Alias** não entram em `terms`. A busca por Issue as consulta na coleção `series` (ver CatalogService).

## Interfaces

### Registro de importação (`ImportRecord`)

Muda em relação à spec 0001:

```
{
  sku, code, kind: "regular" | "variant" | "reprint", url, title,   // obrigatórios
  publisherCollection?: { code, name, number? },
  …o resto como antes (isbn, pages, binding, releaseDate, authors, editorial, isPreSale, coverUrl, price, originalContentHtml, missingFields)
}
```

A classe base não sabe ler SKU. Quem calcula `code` e `kind` é a fonte.

### Regras do `ImporterService`

**`plan`:**
1. Tira duplicatas por SKU (vale o primeiro) e agrupa os registros por `code`.
2. Busca as Publications desses códigos, apagadas incluídas: uma Publication apagada continua "existindo", como na spec 0001.
3. Para cada código:
   - **Ainda não está no Catalog:**
     - O melhor registro do grupo vira a Publication. A ordem de preferência é `regular`, depois `reprint`, depois `variant`.
     - As variantes do grupo vão para `variants`; outras reimpressões são ignoradas.
     - Se o grupo só tem variantes, a primeira vira a Publication, e a capa dela é a principal.
   - **Já está no Catalog:**
     - `variant` com SKU que a Publication ainda não tem (nem em `source.sku` nem em `variants`) é acrescentada.
     - `regular`, numa Publication cujos dados vêm de uma Variant (`source.kind` igual a `variant`), **assume a Publication**: os dados dela substituem os da Publication, e a capa que era principal passa para `variants`.
     - O resto é `existing`: reimpressão, variante já conhecida, principal já conhecida, ou qualquer registro de uma Publication apagada.
4. Interpreta o "Conteúdo original" das Publications novas e das que serão assumidas, como na spec 0001.

```
ImportPlan = {
  source, url, found, ignoredFilters, failures,
  existing: [{ sku, title }],
  toImport: [PlannedPublication + variants: [{ sku, coverUrl }]],
  toAddVariant: [{ publicationId, title, sku, coverUrl }],
  toTakeOver: [PlannedPublication + publicationId],
}
```

**`execute`:**
- **Publication nova:** é criada como na spec 0001, já com `variants`.
- **Variant acrescentada:** é gravada com um único `$push`, protegido contra repetição: duas importações ao mesmo tempo não a duplicam.
- **Publication assumida:**
  1. Grava as Series e as Issues, como na criação.
  2. Atualiza a Publication: troca `source` e os dados do produto, recalcula `contents`, `originalContent` e `pending`, põe a capa antiga em `variants` e tira dela o SKU novo.
  3. Acrescenta uma entrada a `prices`, sem apagar as anteriores.
- **Chave duplicada em `(source.name, source.code)`:** conta como `existing`. Qualquer outro erro num item vai para `failures`, e os demais itens seguem.

```
ImportReport = {
  created, existing, pending, preSale, missingFields, failures,   // como antes
  variantsAdded: [{ sku, title }],
  takenOver: [{ sku, title }],      // Publications que receberam a capa principal
}
```

**CLI:** o plano mostra também "Capas variantes a acrescentar" e "Capas principais a receber". O relatório ganha as seções "Capas variantes acrescentadas" e "Capa principal recebida".

### `PaniniImporterService`

**SKU:**
- `^([A-Z]{5}\d{3})(V\d*|R\d*)$`: o grupo 1 é o `code`, `V…` dá `variant` e `R…` dá `reprint`.
- Qualquer outro SKU é `regular`, com `code` igual ao SKU. Os sufixos `B`, `BC`, `BOX`, `BR`, `C` e `P` são boxes, kits e coleções completas: produtos próprios. Numa amostra de 1.536 produtos (2026-12-16), nenhum combinava `V` com `R`.

**Título:** numa variante, o sufixo ` - Capa Variante…` sai do título (`Absolute Batman 07 - Capa Variante 2` vira `Absolute Batman 07`). Assim, uma Publication que só tem a variante já nasce com o título certo.

**Título e Publisher Collection:** o atributo `collection` da Panini traz nomes internos (`ABSOLUTE FLASH N.01`, `SUPER-EROES AS LENDAS DC`), então o nome da coleção sai do título, e o título perde a numeração, que o número na coleção já mostra.
- **A numeração** é a primeira destas formas que casar no título: "do total" (`A Saga Do Batman Vol. 15/71`, `A Saga Da Liga Da Justiça 01/24`, com o número depois da barra), volume (`Sandman Apresenta Vol. 6: Garotos Detetives Mortos`) e número no fim, talvez depois de um traço (`Absolute Batman 03`, `Batman: Silêncio 2 - 02`).
- **O nome da coleção** é o que vem antes da numeração; **o título** é o título sem ela, com o subtítulo (`Grandes Heróis DC: Os Novos 52 Vol. 10 - Superman: …` vira `Grandes Heróis DC: Os Novos 52 - Superman: …`).
- **O número** é o do título. Por isso nunca falta: a Panini às vezes não manda o atributo `number`, e o título o tem.
- **Edição única:** quando o título não tem numeração (`Batman: Lenda Imortal`, `Batman: Ano Um (DC De Bolso)`) ou o número dele não é o do atributo `number`, porque então faz parte do nome (`Superman 1978`, nº 1), a Publication fica sem número, mesmo que a Panini ponha um ("nº 1"). O título fica inteiro e é também o nome da coleção. Sem `collection_code`, não há coleção, e o título fica com a numeração.

**Mapeamento:** além da tabela da spec 0001:

| `ImportRecord` | Panini |
|---|---|
| `url` | `https://panini.com.br/` + `url_key` |
| `publisherCollection` | `collection_code` + `number`, com o nome e o número tirados do título (ver acima) |

### `CatalogService`

Um service novo, que recebe os repositórios de Publication, Series e Issue. Fica em `Services.catalog` e só lê.

**`searchPublications(query) → PublicationPage`**

```
CatalogQuery = {
  text?: string,
  publisherCollection?: string,       // código
  editorial?: string,
  preSale?: true,
  pending?: true,
  sort: "recent" | "title" | "number", // padrão "recent"
  page: number,                       // a partir de 1
}

PublicationPage = {
  items: PublicationSummary[],
  total: number, page: number, pageSize: 24, totalPages: number,
}

PublicationSummary = {
  id, title, coverUrl, isPreSale, pending,
  coverCount: number,                 // 1 + variants
  publisherCollection: { name, number } | null,              // a linha "Coleção · nº" do cartão
  matchedIssue: { name, searchText } | null,   // a linha "Contém": a Issue como na página da Publication
}
```

- **Texto:** é dividido em palavras por `TextUtils.toSearchWords`, como os termos. Uma Publication casa quando **toda** palavra é o começo de algum dos `search.terms`. Cada palavra vira uma regex no banco, então há limite: o texto tem até 200 caracteres (a página corta o excesso; o `CatalogService` recusa mais que isso) e contam só as 8 primeiras palavras distintas.
- **Issue:** se o texto também puder ser lido como Issue, a busca acha as Publications que a reúnem.
  - O texto passa pelo `OriginalContentParser` e vale só um candidato com número: `Batman (2016) 45`, ou `Batman 45`, que casa com qualquer ano.
  - A Series é achada pela chave ou por um Series Alias; sem ano, por todas as chaves que começam com o título.
  - Depois vêm as Issues com esse número e as Publications que as contêm (`contents.issueId`).
  - Essas Publications entram no resultado mesmo que as palavras não casem, e trazem `matchedIssue`: a primeira das Issues achadas, na ordem de `contents`.
  - Buscar só o título de uma Series (`Batman`) não é busca por Issue: acha pelas palavras, porque os títulos das Series de `contents` estão em `search.terms`.
- **Relevância**, quando há texto:
  1. Publications com `matchedIssue`;
  2. `search.title` começando com o texto;
  3. `search.title` com todas as palavras;
  4. o resto.
  Dentro de cada grupo, vale a ordem escolhida.
- **Ordens:**
  - `recent`: as pré-vendas no topo, mesmo sem data ou com a data da fonte já passada; depois, `releaseDate` decrescente, com a data vazia por último.
  - `title`: `search.title` crescente; o mesmo título (as Publications de uma coleção) segue `search.number`.
  - `number`: `search.collection`, o código (separa duas coleções com o mesmo nome) e `search.number` (`10` depois de `9`; sem número, antes do primeiro).
- **Filtros:**
  - `publisherCollection`: `publisherCollection.code`.
  - `editorial`, `isPreSale` e `pending`: igualdade.
  - Sem filtro de ano: a `releaseDate` da Panini é a da última impressão, e uma reimpressão da nº 1 apareceria no ano errado. Sem filtro de encadernação, por escolha do produto.
  - Os filtros se combinam entre si e com o texto.
- **Página além do fim:** devolve `items` vazio, com o `total` real.

**`getPublication(id: string) → PublicationDetail | null`**
- Devolve `null` para um id que não é ObjectId válido, inexistente ou apagado.

```
PublicationDetail = {
  id, title, coverUrl, isPreSale, pending,
  releaseDate, pages, binding, authors, editorial,
  publisherCollection: { name, number } | null,
  sourceUrl,
  variants: [{ sku, coverUrl }],
  contents: [{ name, searchText }],                 // na ordem da Publication: "Batman (2016) #45" e "Batman (2016) 45"
  unparsed: string[],                               // trechos não interpretados, para o aviso de pendente
}
```

Um dado ausente vem `null`, e o front escreve "não informado". O ISBN e o preço não saem do service, porque não aparecem na tela. O detalhe é montado pelo schema de saída `PublicationDetailFromDocumentSchema` (`schemas/catalog/`), que guarda o transform a partir do documento; o front usa o type inferido dele.

**`filterOptions() → { publisherCollections: [{ code, name }], editorials: string[] }`**
- Só valores que existem nas Publications não apagadas, em ordem alfabética.
- Com nomes diferentes para o mesmo código, a coleção aparece uma vez, com o primeiro nome em ordem alfabética.

### Páginas

**`/`: Publicações**
- **Parâmetros da URL:** `busca`, `colecao` (código da Publisher Collection), `linha`, `pre-venda=1`, `pendentes=1`, `ordem` (`recentes` \| `titulo` \| `numero`) e `pagina`.
- **Leitura dos parâmetros:** um schema Zod os traduz para a `CatalogQuery`. Um parâmetro com formato inválido é ignorado, nunca vira erro; um valor bem formado que não existe no Catalog (uma coleção que não há) só não acha nada.
- **Estrutura:** cabeçalho com a busca, filtros, total, grade de capas e paginação. Os resultados ficam em `<Suspense>`, com um esqueleto enquanto carregam.
- **Busca e filtros:** a busca do cabeçalho é um formulário GET e começa uma busca nova, sem filtros. Os filtros e a ordem são um formulário cliente com react-hook-form, cujos campos têm os nomes dos parâmetros: a cada mudança, ele navega para o endereço com a busca atual e só os campos preenchidos, voltando à primeira página. Os filtros dependem de JavaScript.
  - Cada chip de seleção é um `<select>` nativo invisível sobre o rótulo, e cada chip de alternância uma caixa de seleção invisível: abrem os controles do sistema e cobrem o chip inteiro como alvo de toque.
- **Vazios:**
  - Catalog sem nenhuma Publication: avisa que ainda não há publicações, sem falar do importador.
  - Busca sem resultado: aviso com um link que limpa busca e filtros.
  - Página além do fim: aviso com um link para a primeira página.

**`/publicacoes/[id]`: Publicação**
- Mostra o `PublicationDetail`.
- `null` chama `notFound()`.
- **Edições originais:** cada uma mostra o `name` e é um link para `/?busca=<searchText>`, o texto no formato que a busca por Issue lê (`Batman (2016) 45`); sem ano ou sem número, a parte some.
- **Capas variantes:** uma miniatura de cada; tocar numa delas a mostra no lugar da capa principal.
- **Pendente:** um aviso com os trechos não interpretados.

**Erros:** uma falha do banco sobe como `database_unavailable` e cai no `error.tsx`, que já tem "tentar de novo". Nenhum código de erro novo.

**Textos:** namespaces novos `Catalog` e `Publication` no `pt-BR.json`.

## Decisões técnicas

- **Variant dentro da Publication.** Variante e capa principal só diferem na capa. Numa amostra de 45 pares, o preço nunca mudou, e o ISBN, que sempre muda, não interessa ao app. Por isso a Variant guarda só `sku` e `coverUrl`. O `sku` é como a próxima importação reconhece a variante, e é por ele que a Collection (item 3) vai dizer qual capa a pessoa tem.
- **A capa principal é a referência.** Quando ela chega a uma Publication que só tinha a variante, os dados dela vencem: na amostra, a data diferia em 10 de 45 pares e o "Conteúdo original" em 3. É a única atualização que o importador faz, e é ela que cumpre a história 5 do PRD.
- **Busca própria, sem Atlas Search** ([ADR 0005](../adr/0005-busca-propria-sem-atlas-search.md)). Palavras normalizadas gravadas no documento, com casamento por prefixo e um índice multikey.
- **Sem cache de leitura.** As páginas leem o banco a cada visita, dentro de `<Suspense>`. Os dados só mudam pelo CLI, que roda em outro processo e não tem como invalidar o cache do Next. Sem cache, o build também não precisa de banco.
- **Capas sem o otimizador do Next.** `next/image` com `unoptimized`: o otimizador guardaria cópias redimensionadas no servidor, e os termos da Panini não permitem copiar as capas. As imagens vêm do CDN da Panini (hoje `d14d9vp3wdof84.cloudfront.net`, já em WebP), com carregamento preguiçoso. Sem capa, ou se ela falhar, aparece a imagem padrão, no mesmo tamanho.
- **Endereço em português e sem biblioteca de estado.** Os parâmetros da URL são texto de interface. O endereço é a fonte do estado: o formulário de filtros parte dele e navega para ele, sem nuqs.
- **Front:**
  - shadcn/ui sobre Base UI, com o código dos componentes no repositório, e lucide-react para ícones.
  - `src/components/ui/` guarda os componentes básicos, e `src/components/catalog/`, os das telas do Catalog.
  - Os tokens ficam em `globals.css`, via `@theme`.
  - O design system é descrito em `docs/design-system.md`, e as convenções vão para o CLAUDE.md.
  - Sem Storybook.
- **Design system antes da fundação.** A tarefa do design system junta as referências e escreve os tokens e o documento. A fundação do front instala as bibliotecas, aplica os tokens e cria só os componentes que as duas páginas usam.
- **Mongo do Playwright.**
  - Um segundo `webServer` do Playwright sobe um Mongo em memória e grava Publications escritas à mão. O Next recebe a conexão por variável de ambiente.
  - As capas de teste são servidas pelo mesmo processo, e uma delas falha de propósito, para testar a imagem padrão.
  - Funciona igual no CI e na máquina local, sem tocar no banco de desenvolvimento.
- **Tamanho da página:** 24, que divide bem em 2, 3, 4 e 6 colunas.

## Testes

Fixtures mínimas, escritas à mão, sem dados da Panini.

**`ImporterService`** (com `FakeImporterService` e o Mongo em memória):
- Principal e variante na mesma importação: uma Publication só, com a variante em `variants`.
- Só a variante: a Publication nasce dela, com a capa dela como principal. Quando a principal chega numa importação seguinte, assume a Publication: o título, a data e as Issues passam a ser os dela, e a capa antiga vai para `variants`.
- Variante nova de uma Publication existente: é acrescentada, sem mudar o resto. Na importação seguinte, aparece como `existing`.
- Reimpressão de uma Publication existente: `existing`, e nada muda.
- Só a reimpressão: vira a Publication.
- Grupo com principal, reimpressão e variante: a principal vence, e a reimpressão é ignorada.
- Registro de uma Publication apagada, de qualquer tipo: `existing`.
- O relatório traz `variantsAdded` e `takenOver`.
- `search.title` e `search.terms` são preenchidos na criação e recalculados quando a capa principal assume a Publication.

**`PaniniImporterService.toRecord`:**
- `ABATM007` dá `regular`; `ABATM007V` e `ABATM007V2` dão `variant` com `code` `ABATM007`; `ABATM001R` e `ADCPO003R2` dão `reprint`.
- `AMADR001B`, `ACBLL001BOX` e `AMNHA001C` dão `regular`, com `code` igual ao SKU.
- O título da variante perde ` - Capa Variante…`, e o da principal fica intacto.
- `url` e `publisherCollection` saem como na tabela de mapeamento.

**`CatalogService`** (com `createServices(db)` e o Mongo em memória):
- Busca:
  - Por palavra do título, ignorando acentos e caixa (`titas` acha `Titãs`).
  - Por prefixo (`bat` acha `Batman`).
  - Por autor, por Publisher Collection e por ISBN.
  - Toda palavra precisa casar.
- Busca por Issue:
  - `Batman (2016) 45` traz as Publications com essa Issue, com `matchedIssue`.
  - `Batman 45` casa com qualquer ano.
  - Um Series Alias também acha.
  - As Publications com Issue vêm antes das que só casaram por palavra.
- Relevância: título que começa com o texto vem antes de título que só o contém.
- Filtros: cada um sozinho, e combinados entre si e com o texto.
- Ordens:
  - `recent` põe a pré-venda no topo e a data vazia por último.
  - `title` ordena alfabeticamente.
  - `number` ordena por coleção e, dentro dela, `10` vem depois de `9`.
- Páginas: 24 por página, `total` e `totalPages` certos, e página além do fim vazia.
- `coverCount` conta as variantes.
- Publications apagadas não aparecem em nada.
- `getPublication`:
  - O detalhe vem com as variantes e as Issues na ordem, sem preço nem ISBN.
  - Id inválido, inexistente ou apagado dá `null`.
- `filterOptions`: só os valores presentes, nas ordens definidas.

**Playwright** (Mongo em memória com dados escritos à mão):
- A página inicial lista as capas, com os avisos "Pré-venda", "Pendente" e "3 capas", e o total.
- Uma capa que falha mostra a imagem padrão no mesmo tamanho.
- Busca:
  - Buscar atualiza o endereço e a lista.
  - Voltar no navegador restaura a busca anterior.
- Buscar uma Issue mostra "Contém Batman (2016) #45".
- Filtro e ordem mudam a lista e ficam no endereço.
- A paginação avança e volta.
- Busca sem resultado mostra o aviso, e o link limpa a busca.
- Catalog vazio mostra o aviso de que não há publicações (num banco sem Publications).
- Abrir uma Publication mostra os dados:
  - um dado ausente aparece como "não informado";
  - tocar numa capa variante a mostra no lugar da principal;
  - há um link para a loja;
  - uma pendente mostra o aviso com os trechos.
- Clicar numa Issue leva à busca por ela.
- Um id inexistente mostra a página de não encontrado.
- Um endereço com parâmetro inválido mostra a lista normalmente.
- Celular (em pé) e tablet (deitado): a grade se adapta, e busca e filtros continuam utilizáveis.

## Fora de escopo

- Páginas de Series e de Issue.
- Corrigir dados, criar Series Alias ou importar pela interface.
- ISBN e preço por Variant, e mostrar o ISBN ou o preço na tela.
- Atlas Search, correção de erros de digitação na busca e busca por sinônimos.
- Cache de leitura e invalidação a partir do CLI.
- Índices para ordenação e filtros antes de uma medição pedir.
- Componentes que as duas páginas não usam, e Storybook.
