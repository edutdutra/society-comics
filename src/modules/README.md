# Domínio

Cada pasta aqui é um módulo de domínio (`catalog/`, `collection/`, ...), nomeado com os termos do [GLOSSARY.md](../../GLOSSARY.md).

Regra: **o domínio não conhece Next, React nem Hono.** Ele recebe o `Db` do Mongo por parâmetro, valida dados com Zod e expõe funções. Quem o chama são os Server Components (leitura) e as rotas Hono (ações). O Biome bloqueia imports proibidos aqui dentro.

Ver [docs/adr/0003](../../docs/adr/0003-hono-como-api-dentro-do-next.md).
