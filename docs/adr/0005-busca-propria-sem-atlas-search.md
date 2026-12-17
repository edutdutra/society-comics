# Busca própria, sem Atlas Search

A busca do Catalog não usa o Atlas Search. Cada Publication guarda as próprias palavras de busca, já normalizadas (sem acento e em minúsculas), num campo com índice multikey, e a consulta casa cada palavra digitada com o começo de alguma delas. O Atlas Search daria relevância melhor e toleraria erros de digitação, mas prende o app ao Atlas e não roda no Mongo em memória dos testes. O índice de texto nativo do Mongo não acha prefixos ("bat" não acha "batman") e só permite um por coleção. Para alguns milhares de Publications, a busca própria basta e continua testável.

## Consequences

- As palavras de busca são derivadas do documento. Quem grava a Publication as recalcula, inclusive quando uma Correction muda um campo que entra nelas.
- Se a busca precisar tolerar erros de digitação ou ordenar melhor por relevância, a troca para o Atlas Search fica restrita ao `CatalogService` e ao campo de busca.
