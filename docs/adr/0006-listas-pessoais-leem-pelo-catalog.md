# Listas pessoais leem pelo Catalog, sem cópia

Um item da Collection ou da Wishlist guarda só a referência à Publication e à capa, sem cópia dos campos dela, ao contrário do que o ADR 0004 previa. As listas pessoais precisam da busca inteira do Catalog: palavras, busca por Issue, filtros, relevância e ordens. Copiar tudo isso para cada item seria copiar quase a Publication inteira e propagar cada Backfill, assunção de capa e Correction para os itens de todos os usuários. Em vez disso, a lista parte das Publications, com a mesma busca do Catalog, e um `$lookup` pelo índice `(userId, publicationId)` traz os itens do usuário. O mesmo `$lookup` dá o filtro "Tenho / Não tenho" e o estado de cada cartão. Copiar o usuário para dentro da Publication também não serve: o Catalog é compartilhado, e a lista de donos cresceria sem limite.

## Consequences

- O custo é uma busca por índice para cada Publication que a consulta percorre. Com alguns milhares de Publications, é barato. Se o Catalog crescer muito, o filtro "Tenho / Não tenho" é o primeiro a sentir, porque percorre o Catalog inteiro.
- A regra geral continua a do ADR 0004: o que se lê sempre de outro documento é copiado. O `$lookup` só entra quando a cópia teria que levar quase o documento inteiro ou cresceria sem limite.
