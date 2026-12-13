@AGENTS.md

# Society Comics

App pessoal (que vai abrir para amigos e talvez para o público) para organizar quadrinhos: catálogo, coleção, lista de desejos e cronologia. Foco inicial: DC publicada no Brasil pela Panini.

## Linguagem do domínio

[GLOSSARY.md](GLOSSARY.md) é a fonte da verdade dos termos. Use-os em código, issues, PRDs e conversas; quando um termo novo surgir ou um existente ficar ambíguo, resolva com a skill `domain-modeling` e atualize o glossário. Decisões de arquitetura ficam em [docs/adr/](docs/adr/): leia os ADRs da área antes de mudá-la.

## Estrutura

- `src/app/`: rotas do Next (páginas, layout). `app/api/[[...route]]/route.ts` é só a ponte que repassa `/api/*` ao Hono.
- `src/components/`: componentes React compartilhados entre páginas.
- `src/i18n/`: configuração do `next-intl` e `messages/pt-BR.json`. Todo texto de interface vem daqui.
- `src/lib/`: utilitários genéricos sem regra de negócio.
- `src/server/`: todo o back. `api/` é o app Hono, criado por `createApi(deps)` para injetar dependências nos testes; `db/` é a conexão com o Mongo (e o Mongo em memória para testes, `test-db.ts`); `env.ts` valida variáveis de ambiente.
- `e2e/`: testes Playwright.

Fronteiras (o Biome as verifica):

- `src/server` é independente do front: a API devolve códigos (ex.: `{ "error": "publication_not_found" }`), nunca texto para a pessoa ler; o front traduz.
- O front (`app/`, `components/`) usa a API (HTTP) para ações. Para leitura, um Server Component chama código de domínio do server direto, sem passar por HTTP (ADR 0003). Ele nunca importa `server/api` ou `server/db`.
- A organização do domínio dentro de `src/server` ainda não está fixada: ela sai da primeira funcionalidade e vira regra aqui.

`cacheComponents` está ligado: um Server Component que lê o banco precisa de `<Suspense>` ou `'use cache'`. Consulte a doc do Next em `node_modules/next/dist/docs/` (ver AGENTS.md).

## Fluxo de trabalho

Cada funcionalidade segue: `/prd` → `/spec` (só quando há complexidade técnica real) → `/issues` → `/implement`. Ordem das funcionalidades em [docs/ROADMAP.md](docs/ROADMAP.md).

## Testes

- Testes existem para **regras de negócio** (ex.: interpretar o "conteúdo original" da Panini em Issues, uma Correction sobreviver à reimportação). Infraestrutura (conexão com o banco, logs, health check, ponte do Hono) não tem teste.
- O seam de cada regra (rota Hono via `api.request()` ou função do server) é decidido na spec. Quando a regra envolve o banco, use o Mongo em memória de `src/server/db/test-db.ts`. Arquivos `*.test.ts` ficam ao lado do código testado.
- Front: só Playwright em `e2e/`; sem testes de componente.
- Antes de declarar qualquer trabalho pronto: `pnpm check` verde, e `pnpm test:e2e` quando tocar em páginas.

## Regras do repositório (ele é público)

- Dados da Panini ficam no banco, nunca no git: fixtures de teste são mínimas e escritas à mão. Sinopses e capas têm restrição de reprodução pelos termos da Panini.
- Segredos só no `.env` (ignorado); toda variável nova entra no `.env.example` sem valor e em `src/server/env.ts`.
- Código, identificadores e termos do glossário em inglês; textos de UI, docs, PRDs e issues em português.
