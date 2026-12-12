@AGENTS.md

# Society Comics

App pessoal (que vai abrir para amigos e talvez para o público) para organizar quadrinhos: catálogo, coleção, lista de desejos e cronologia. Foco inicial: DC publicada no Brasil pela Panini.

## Linguagem do domínio

[GLOSSARY.md](GLOSSARY.md) é a fonte da verdade dos termos. Use-os em código, issues, PRDs e conversas; quando um termo novo surgir ou um existente ficar ambíguo, resolva com a skill `domain-modeling` e atualize o glossário. Decisões de arquitetura ficam em [docs/adr/](docs/adr/): leia os ADRs da área antes de mudá-la.

## Arquitetura

Três camadas (ADR 0003):

- `src/modules/<módulo>`: domínio puro. Recebe o `Db` do Mongo por parâmetro, valida com Zod. O Biome bloqueia imports de Next, React e Hono aqui.
- `src/server/api`: app Hono montado em `/api`. Ações do usuário, importadores, clientes externos. Construído por `createApi(deps)` para injetar dependências nos testes.
- `src/app`: páginas. Server Components leem direto do domínio, sem passar pela API.

`cacheComponents` está ligado: um Server Component que lê o banco precisa de `<Suspense>` ou `'use cache'`. Consulte a doc do Next em `node_modules/next/dist/docs/` (ver AGENTS.md).

## Fluxo de trabalho

Cada funcionalidade segue: `/prd` → `/spec` (só quando há complexidade técnica real) → `/issues` → `/implement`. Ordem das funcionalidades em [docs/ROADMAP.md](docs/ROADMAP.md).

## Testes

- Domínio e API: Vitest com Mongo real em memória (`tests/helpers/mongo.ts`); a API é exercitada por `api.request()`, sem subir servidor.
- Páginas (inclusive Server Components async): Playwright em `tests/e2e/`.
- Antes de declarar qualquer trabalho pronto: `pnpm check` verde, e `pnpm test:e2e` quando tocar em páginas.

## Regras do repositório (ele é público)

- Dados da Panini ficam no banco, nunca no git: fixtures de teste são mínimas e escritas à mão. Sinopses e capas têm restrição de reprodução pelos termos da Panini.
- Segredos só no `.env` (ignorado); toda variável nova entra no `.env.example` sem valor e em `src/server/env.ts`.
- Código, identificadores e termos do glossário em inglês; textos de UI, docs, PRDs e issues em português.
- Todo texto de interface vem de `messages/pt-BR.json` via `next-intl`.
