# Hono como API HTTP, montado dentro do Next

A API HTTP do app é um app Hono montado numa rota catch-all do Next (`/api/[[...route]]`), em vez das rotas de API nativas do Next. Isso deixa a API independente do framework (testável com `app.request()` sem subir servidor, extraível para um serviço separado sem reescrita) e dá ao frontend um cliente tipado (`hono/client`). Express e Fastify foram descartados porque usam o modelo `req`/`res` do Node, incompatível com os handlers `Request → Response` do Next sem adaptadores frágeis ou um custom server.

## Consequences

- Todo o back vive em `src/server` (Hono em `src/server/api`); `app/api/[[...route]]/route.ts` é só a ponte.
- Ações do front passam pela API; Server Components leem chamando código de domínio do server direto, sem round-trip HTTP dentro do mesmo servidor.
- Se um dia a API precisar virar serviço próprio (ex.: Fastify em `apps/api`), troca-se só a camada HTTP.
