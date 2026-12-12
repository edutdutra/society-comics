# Society Comics

Um lugar para organizar quadrinhos: o catálogo do que é publicado, a coleção que eu tenho, a lista de desejos e a cronologia das histórias. O foco inicial é DC publicada no Brasil pela Panini.

> Em construção. O esqueleto está pronto; as funcionalidades entram uma a uma, conforme o [roadmap](docs/ROADMAP.md).

## Stack

- [Next.js](https://nextjs.org) (App Router) + TypeScript estrito
- [Hono](https://hono.dev) como API HTTP, montado dentro do Next
- [MongoDB](https://www.mongodb.com) (Atlas) com o driver oficial e [Zod](https://zod.dev)
- [next-intl](https://next-intl.dev) para i18n (pt-BR)
- [Vitest](https://vitest.dev) + `mongodb-memory-server`, [Playwright](https://playwright.dev) e [Biome](https://biomejs.dev)
- GitHub Actions em todo PR

## Rodando localmente

Requisitos: Node 24.15+ e pnpm.

```bash
pnpm install
cp .env.example .env   # preencha MONGODB_URI com a connection string do Atlas
pnpm dev               # http://localhost:3000
```

```bash
pnpm check      # lint + typecheck + testes (não precisa de banco)
pnpm test:e2e   # Playwright
```

## Como o projeto é construído

O projeto é desenvolvido com o [Claude Code](https://claude.com/claude-code) num fluxo documentado:

1. **PRD** em [`docs/prd/`](docs/prd/): o problema e o que construir.
2. **Spec** em [`docs/specs/`](docs/specs/): como construir, quando há complexidade técnica.
3. **Issues** no GitHub: fatias verticais com critérios de aceite.
4. **Implementação** com TDD, uma branch e um PR por issue.

A linguagem do domínio vive no [GLOSSARY.md](GLOSSARY.md), e as decisões de arquitetura nos [ADRs](docs/adr/).

## Aviso

Projeto pessoal, sem afiliação com a DC Comics ou a Panini. Dados de catálogo não são redistribuídos por este repositório.
