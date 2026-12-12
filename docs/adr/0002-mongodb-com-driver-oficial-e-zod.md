# MongoDB (Atlas) com driver oficial e Zod

O domínio é bem relacional (Publication ↔ Issue é muitos-para-muitos; Collection e Wishlist referenciam o Catalog), o que naturalmente apontaria para Postgres. Escolhemos MongoDB mesmo assim: familiaridade do autor, plano gratuito do Atlas suficiente para a escala esperada e nenhuma dependência de Docker. As relações são feitas por referência entre documentos, e a integridade é responsabilidade do código da aplicação, não do banco.

Acesso via driver oficial `mongodb` com schemas Zod, não Mongoose: validação explícita e tipos TypeScript derivados do mesmo schema, reutilizável para validar dados vindos do importador.

## Consequences

- Testes usam `mongodb-memory-server` (Mongo real em memória, sem Docker nem rede).
- Qualquer regra de integridade referencial (ex.: não remover uma Publication que está em alguma Collection) precisa de teste, porque o banco não a garante.
