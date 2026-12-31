@AGENTS.md

# Society Comics

App pessoal (que vai abrir para amigos e talvez para o público) para organizar quadrinhos: catálogo, coleção, lista de desejos e cronologia. Foco inicial: DC publicada no Brasil pela Panini.

## Linguagem do domínio

[GLOSSARY.md](GLOSSARY.md) é a fonte da verdade dos termos. Use-os em código, issues, PRDs e conversas; quando um termo novo surgir ou um existente ficar ambíguo, resolva com a skill `domain-modeling` e atualize o glossário. Decisões de arquitetura ficam em [docs/adr/](docs/adr/): leia os ADRs da área antes de mudá-la.

## Estrutura

- `src/app/`: rotas do Next (páginas, layout). `app/api/[[...route]]/route.ts` é só a ponte que repassa `/api/*` ao Hono.
- `src/components/`: componentes React compartilhados entre páginas.
- `src/config/`: constantes do front que várias telas e componentes leem, sem React (ex.: `LIST_SCOPES`, com o endereço e as ordens de cada lista). Segue as fronteiras do front.
- `src/i18n/`: configuração do `next-intl` e `messages/pt-BR.json`. Todo texto da interface web vem daqui (o CLI só usa as traduções de `Errors`).
- `src/lib/`: utilitários genéricos sem regra de negócio, em classes com métodos estáticos (ex.: `HtmlUtils.toText`). Toda regex fica em `RegexUtils` (`src/lib/regex-utils.ts`), como propriedade estática com nome e descrição (ex.: `RegexUtils.HTML_TAG`); nada de regex literal no meio do código.
- `src/server/`: todo o back. `api/` é o app Hono, criado por `createApi(deps)` para injetar dependências nos testes; `db/` é a conexão com o Mongo (e o Mongo em memória para testes, `test-db.ts`); `env.ts` valida variáveis de ambiente.
- `src/cli/`: comandos de terminal (ex.: importar). É apresentação, como `app/`, e chama os services. Os textos ficam em português no próprio comando; só os erros vêm do `pt-BR.json` (`Errors`), traduzidos pelo `code`.
- `e2e/`: testes Playwright.

Fronteiras (o Biome as verifica):

- `src/server` é independente do front: a API devolve códigos (ex.: `{ "error": "publication_not_found" }`), nunca texto para a pessoa ler; o front traduz.
- O front (`app/`, `components/`) usa a API (HTTP) para ações. Para leitura, um Server Component chama código de domínio do server direto, sem passar por HTTP (ADR 0003). Ele nunca importa `server/api` ou `server/db`.
- Organização do domínio dentro de `src/server` (definida na spec 0001):
  - `schemas/`: todos os schemas Zod do server. `schemas/models/` tem os documentos do Mongo, um arquivo por entidade, que estendem o `BaseDocumentSchema` (`_id`, `createdAt`, `updatedAt`, `deletedAt`); objetos internos com nome próprio viram sub-schemas exportados. Os demais schemas ficam em outra pasta de `schemas/` por área (ex.: `schemas/importer/`). A interface de um service também é schema ali: a entrada (ex.: `CatalogQuerySchema`) e a saída, com o transform a partir do documento (ex.: `PublicationDetailFromDocumentSchema`, em `schemas/catalog/`). O service só chama `parse`, e quem chama usa os types inferidos (`z.output`). Um type usado só dentro de um arquivo fica nele, e o das dependências do construtor (`CatalogDeps`) fica com a classe.
  - **Leitura entre documentos:** o que se lê sempre de outro documento é copiado nele, junto com o id (ADR 0004), e o repositório do original propaga as mudanças. `$lookup` só quando a cópia teria que levar quase o documento inteiro ou cresceria sem limite (ADR 0006).
  - **Coleções do Mongo:** no plural e em snake_case (`publications`, `collection_items`).
  - `repositories/`: acesso ao Mongo. Um `BaseRepository<T>` genérico (create, find, update, upsert, softDelete…) e um repositório por entidade herdando dele. O base preenche `createdAt`/`updatedAt` e apaga só com soft delete (`deletedAt`); as leituras dele ignoram os apagados, salvo com `{ withDeleted: true }`. Um campo derivado do próprio documento (ex.: `search` da Publication) é calculado pelo repositório em `derive`, a cada criação e alteração; quem chama nunca o informa (`NewPublication`). Sem regra de negócio; quando a entidade é copiada em outros documentos (ADR 0004), o repositório dela propaga a mudança para as cópias. Índice só entra junto com a consulta que o usa, ou para garantir unicidade.
  - `services/`: regras de negócio, em classes que recebem os repositórios no construtor. Funções auxiliares ficam dentro da classe, como métodos privados. Uma família de services com a mesma forma usa uma classe base abstrata (ex.: `ImporterService`, com uma classe filha por fonte).
  - Quem está fora de `src/server` recebe os services prontos de `getServices()`, que conecta no banco e monta repositórios e services (os testes usam `createServices(db)` com o Mongo em memória). Nunca importa `repositories` nem `db`. Os Server Components leem pelos services, as ações do front passam pela API e o CLI chama os services direto.

`cacheComponents` está ligado: um Server Component que lê o banco precisa de `<Suspense>` ou `'use cache'`. Consulte a doc do Next em `node_modules/next/dist/docs/` (ver AGENTS.md).

## Front

- **Visual:** [docs/design-system.md](docs/design-system.md) define cores, tipografia, espaçamento e a aparência de cada componente; leia a seção do componente antes de criá-lo ou mudá-lo. Os valores ficam em `src/app/globals.css`: use as classes dos tokens (`bg-primary`, `text-muted-foreground`, `bg-presale`, `rounded-xl`, `font-heading`), nunca uma cor ou um tamanho solto. Um token novo entra no `globals.css` e na tabela do documento.
- **Tema:** claro e escuro pela preferência do sistema (`prefers-color-scheme`); a variante `dark:` do Tailwind segue a mesma preferência, sem classe `.dark`.
- **Componentes:** shadcn/ui sobre Base UI, adicionados com `pnpm dlx shadcn@latest add <nome>` em `src/components/ui/`. O código é nosso: ajuste-o ao design system (o `Button` já tem 44px de altura, o alvo de toque mínimo). Só entra o componente que uma página usa.
- **Organização:** um componente por arquivo, com o type das props e o que só ele usa no mesmo arquivo. O que mais de um componente lê fica em `src/config` (como o formato do endereço das listas, `LIST_PARAMS`, e a leitura dele, `LIST_QUERY_SCHEMAS`), e as peças genéricas, em `src/lib` (`UrlParamSchemas`). Os de uma tela ficam na pasta dela (`src/components/catalog/`). Os genéricos, que outras listas e páginas reaproveitam (`Header`, `PageMain`, `EmptyState`), ficam em `src/components/`; os que só existem juntos ganham uma pasta (`src/components/pagination/`).
- **Ações:** uma ação do front na API é uma mutation do React Query num hook próprio, em arquivo à parte ao lado do componente que o usa (`use-backfill.ts` ao lado de `backfill-button.tsx`). O hook chama a API pelo `ApiClient` (`src/lib/api-client.ts`), que valida a resposta com o schema e transforma toda falha em `ApiError` com o `code`. O retorno vai num toast (`sonner`), com a tradução do `code` no erro; quando a ação muda os dados da página, o hook chama `router.refresh()`, que roda de novo os Server Components sem recarregar a página.
- **`cn`:** vem do pacote `cn` (do shadcn), importado direto: é a única função solta fora do padrão de classes do `src/lib`.
- **Páginas:** o conteúdo fica dentro de `PageMain`, que dá a largura máxima e as margens. Ícones vêm do `lucide-react`.
- **Quem está usando:** um Server Component lê o User da sessão com `Session.currentUser()` (ou `currentUserId()`, para os services), de `src/lib/session.ts`, dentro de `<Suspense>`; `null` é o Visitor. Uma página pessoal leva o Visitor a `/entrar?voltar=<endereço>`. Na API, a rota pede o User com `userIdOf(c)`, que dá 401 `unauthenticated` ao Visitor. Um erro de ação vai pelo `useApiErrorToast`, que também atualiza a página quando a sessão terminou.

## Erros

- Erro esperado é uma subclasse de `AppError` (`src/server/errors.ts`) com um `ErrorCode` e uma mensagem em inglês para quem desenvolve: `throw new NotFoundError("publication_not_found", "Publication 123 not found", { context: { publicationId } })`. Embrulhe falhas de terceiros passando o erro original em `cause`.
- Dados de fora (requisição, importador) passam por `validate(schema, input)`, que lança `ValidationError` com os campos inválidos.
- O handler central (`src/server/api/error-handler.ts`) responde `{ error: { code, message, fields?, requestId? } }` com o status do erro e loga com o `requestId`. Erro que não é `AppError` vira `500 internal_error`, sem detalhes na resposta. Rotas não capturam erro só para responder: deixam subir.
- Código novo em `ErrorCode` exige tradução em `Errors` no `pt-BR.json`; o typecheck falha se faltar. O front mostra a tradução do `code`, nunca a `message`.
- Páginas: `app/error.tsx` (erro inesperado, com `retry`) e `app/not-found.tsx` (via `notFound()`).

## Fluxo de trabalho

Cada funcionalidade segue: `/prd` → `/spec` (só quando há complexidade técnica real) → `/issues` → `/implement`. Ordem das funcionalidades em [docs/ROADMAP.md](docs/ROADMAP.md).

Commits seguem o Conventional Commits, em inglês, com o número da issue como escopo: `feat(issue-6): import a Panini publisher collection`. Isso vale também para os commits de ajuste num PR. Commit sem issue usa `no-issue` como escopo (ex.: `chore(no-issue): update dependencies`).

Branches seguem o mesmo escopo: `issue-<número>/<título-curto>`, ou `no-issue/<título-curto>` sem issue. O título é em inglês, em kebab-case, e diz o que a branch entrega: `issue-29/filter-and-sort`, `no-issue/general-cleanup`.

## Testes

- Testes existem para **regras de negócio** (ex.: interpretar o "conteúdo original" da Panini em Issues, uma Correction sobreviver à reimportação). Infraestrutura (conexão com o banco, logs, health check, ponte do Hono) não tem teste.
- O seam de cada regra (rota Hono via `api.request()` ou função do server) é decidido na spec. Quando a regra envolve o banco, use o Mongo em memória de `src/server/db/test-db.ts`. Arquivos `*.test.ts` ficam ao lado do código testado.
- Front: só Playwright em `e2e/`; sem testes de componente.
- O Playwright sobe um Mongo em memória com Publications inventadas (`e2e/support/fixtures.ts`), pelo servidor de apoio `e2e/support/server.ts`, que também serve as capas de teste. Um teste que muda o Catalog (como esvaziá-lo) roda num projeto próprio, depois dos demais, e o devolve ao padrão no fim. Os testes pessoais entram como um User comum (`startSignedIn`): o servidor de apoio abre a sessão (`POST /sessao`), sem passar pelo Google; os de "Pessoas" (`e2e/people/`) entram como Admin, num projeto próprio, em série; os demais rodam como Visitor.
- Antes de declarar qualquer trabalho pronto: `pnpm check` verde, e `pnpm test:e2e` quando tocar em páginas.

## Regras do repositório (ele é público)

- Dados da Panini ficam no banco, nunca no git: fixtures de teste são mínimas e escritas à mão. Sinopses e capas têm restrição de reprodução pelos termos da Panini.
- Segredos só no `.env` (ignorado); toda variável nova entra no `.env.example` sem valor e em `src/server/env.ts`.
- Código, identificadores e termos do glossário em inglês; textos de UI, docs, PRDs e issues em português.
