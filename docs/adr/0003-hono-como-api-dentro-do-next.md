# Hono como API HTTP, montado dentro do Next

A API HTTP do app é um app Hono montado numa rota catch-all do Next (`/api/[[...route]]`), em vez das rotas de API nativas do Next. Isso deixa a API independente do framework (testável com `app.request()` sem subir servidor, extraível para um serviço separado sem reescrita) e dá ao frontend um cliente tipado (`hono/client`). Express e Fastify foram descartados porque usam o modelo `req`/`res` do Node, incompatível com os handlers `Request → Response` do Next sem adaptadores frágeis ou um custom server.

## Consequences

- Três camadas: **domínio** em `src/modules/*` (puro, sem Next nem Hono), **Hono** para escrita/ações e clientes externos, **Server Components** leem direto do domínio (sem round-trip HTTP dentro do mesmo servidor).
- Se um dia a API precisar virar serviço próprio (ex.: Fastify em `apps/api`), troca-se só a camada HTTP.
