# PRD 0003: Collection e Wishlist

**Status:** em andamento
**Spec:** [0003](../specs/0003-collection-e-wishlist.md)
**Issues:** [#54](https://github.com/edutdutra/society-comics/issues/54), [#55](https://github.com/edutdutra/society-comics/issues/55), [#56](https://github.com/edutdutra/society-comics/issues/56), [#57](https://github.com/edutdutra/society-comics/issues/57), [#58](https://github.com/edutdutra/society-comics/issues/58), [#59](https://github.com/edutdutra/society-comics/issues/59), [#60](https://github.com/edutdutra/society-comics/issues/60), [#61](https://github.com/edutdutra/society-comics/issues/61), [#62](https://github.com/edutdutra/society-comics/issues/62), [#63](https://github.com/edutdutra/society-comics/issues/63)

## Problema

O app já mostra o que existe no Catalog, mas não sabe nada sobre mim: não dá para marcar o que eu tenho nem o que eu quero. Continuo controlando a minha coleção fora do app, e não consigo responder às perguntas de quem coleciona: tenho esta? Qual capa? O que me falta de A Saga do Batman? O que eu queria e está saindo agora?

## Solução

Cada Publication do Catalog ganha dois botões: **Tenho** e **Quero**. Eles ficam no cartão da lista, para marcar várias seguidas, e na página da Publication, onde dá para escolher a capa: a principal ou uma capa variante. Dá para ter mais de uma capa da mesma Publication, e para querer uma capa específica ou qualquer capa.

Duas páginas novas, **Minha coleção** e **Lista de desejos**, mostram o que tenho e o que quero, com a mesma grade, busca, filtros e ordem de "Publicações". Em "Publicações", cada cartão mostra se tenho ou quero aquela Publication, e um filtro "Tenho / Não tenho" mostra o que me falta.

Ter uma capa que eu queria a tira da Lista de desejos sozinha. Desmarcar não pede confirmação: um aviso traz o botão "Desfazer".

Até existir login (item 6 do [ROADMAP](../ROADMAP.md)), há um único dono: eu. Mesmo assim, a Collection e a Wishlist já nascem ligadas a um usuário ([ADR 0001](../adr/0001-catalogo-compartilhado-dados-pessoais-por-usuario.md)).

## Histórias de usuário

### Dono dos dados

1. Como dono do app, quero que a Collection e a Wishlist sejam minhas, ligadas a mim e não ao app, para que, quando o login chegar, elas continuem sendo minhas sem migração.
2. Como dono do app, quero usar a Collection e a Wishlist já, sem esperar o login.

### Marcar o que tenho

3. Como colecionador, quero marcar "Tenho" no cartão de uma Publication, para montar a minha coleção marcando várias seguidas sem abrir cada uma.
4. Como colecionador, quero que "Tenho" no cartão marque a capa principal, que é a que tenho na maioria das vezes.
5. Como colecionador, quero marcar "Tenho" na página da Publication para a capa principal, e em cada miniatura de "Capas variantes" para aquela Variant, para registrar exatamente qual capa tenho.
6. Como colecionador, quero ter a capa principal e uma ou mais Variants da mesma Publication ao mesmo tempo, cada uma como um item da minha coleção.
7. Como colecionador, quero que a mesma capa conte uma vez só: marcar de novo uma capa que já tenho não cria outro item.
8. Como colecionador, quero desmarcar "Tenho" no cartão de "Publicações" e tirar da minha coleção todas as capas que tenho daquela Publication.
9. Como colecionador, quero desmarcar "Tenho" numa capa na página da Publication e tirar só aquela capa.
10. Como colecionador, quero que desmarcar não peça confirmação, e que um aviso ("Removida da sua coleção") traga o botão "Desfazer", que devolve tudo o que saiu, inclusive várias capas de uma vez.
11. Como colecionador, quero só marcar e desmarcar, sem preencher nada: a data em que o item entrou é registrada sozinha.

### Marcar o que quero

12. Como colecionador, quero marcar "Quero" no cartão de uma Publication e querer qualquer capa dela.
13. Como colecionador, quero marcar "Quero" na página da Publication para qualquer capa, e em cada miniatura de "Capas variantes" para aquela Variant, para querer uma capa específica.
14. Como colecionador, quero que uma Publication na Lista de desejos seja "qualquer capa" ou uma ou mais capas específicas, nunca os dois: marcar uma capa específica quando eu queria qualquer capa troca o desejo para só aquela capa.
15. Como colecionador, quero que tirar a última capa específica que eu queria tire a Publication da Lista de desejos.
16. Como colecionador, quero desmarcar "Quero" no cartão e tirar a Publication da Lista de desejos, com qualquer desejo que houvesse nela.
17. Como colecionador, quero que desmarcar "Quero" também não peça confirmação e traga "Desfazer".

### Collection e Wishlist juntas

18. Como colecionador, quero que, ao marcar "Tenho" numa capa que eu queria, ela saia da Lista de desejos sozinha.
19. Como colecionador, quero que, se eu queria qualquer capa e passo a ter uma capa qualquer daquela Publication, o desejo saia sozinho.
20. Como colecionador, quero que, se eu queria uma Variant e passo a ter a capa principal, o desejo pela Variant continue.
21. Como colecionador, quero não poder querer uma capa que já tenho, mas poder querer outra capa de uma Publication que já tenho.
22. Como colecionador, quero marcar "Tenho" direto no cartão da Lista de desejos depois de comprar: marca a capa daquele cartão ("qualquer capa" marca a principal), o desejo sai e o aviso diz "Movida para sua coleção", com "Desfazer".

### Ver o estado no Catalog

23. Como colecionador, quero ver em cada cartão de "Publicações" e de "Mais da coleção" se tenho e se quero aquela Publication, com os botões preenchidos quando sim.
24. Como colecionador, quero que os botões fiquem sempre visíveis, e não só ao passar o mouse, para funcionarem no celular.
25. Como colecionador, quero ver na página da Publication o estado de cada capa: quais tenho e quais quero.
26. Como colecionador, quero filtrar "Publicações" por "Tenho / Não tenho" e combinar com a busca e os outros filtros, para saber, por exemplo, o que me falta de uma coleção da editora.

### Minha coleção

27. Como colecionador, quero uma página "Minha coleção", com link no cabeçalho, para ver o que tenho.
28. Como colecionador, quero ver em "Minha coleção" um cartão por capa que tenho, com a imagem daquela capa: duas capas da mesma Publication são dois cartões.
29. Como colecionador, quero que cada cartão de "Minha coleção" leve à página da Publication, e que o "Tenho" dele tire só aquela capa.
30. Como colecionador, quero buscar e filtrar "Minha coleção" como em "Publicações" (coleção da editora, pré-venda e pendente), inclusive pela edição original que a Publication reúne.
31. Como colecionador, quero ver primeiro o que adicionei por último, e poder ordenar por título, por número na coleção da editora ou por lançamento.
32. Como colecionador, quero ver o total de itens da minha coleção, contando cada capa, para o número bater com a grade.
33. Como colecionador, quero páginas numeradas e busca, filtros, ordem e página no endereço, como em "Publicações".
34. Como colecionador, quero ver quais publicações da minha coleção estão pendentes, para saber quais têm a lista de edições incompleta.

### Lista de desejos

35. Como colecionador, quero uma página "Lista de desejos", com link no cabeçalho, para ver o que quero.
36. Como colecionador, quero ver em "Lista de desejos" um cartão por desejo: uma capa específica mostra a imagem dela, e "qualquer capa" mostra a principal.
37. Como colecionador, quero que o "Quero" do cartão da Lista de desejos tire aquele desejo.
38. Como colecionador, quero buscar e filtrar a Lista de desejos como "Minha coleção".
39. Como colecionador, quero ver primeiro os lançamentos mais recentes, com as pré-vendas no topo, para saber o que está saindo para comprar, e poder ordenar também pelo que adicionei por último, por título ou por número na coleção da editora.
40. Como colecionador, quero ver o total de itens da Lista de desejos.

### Vazios, erros e bordas

41. Como colecionador, quero, com a minha coleção vazia, um aviso que me leve a "Publicações" ("Sua coleção está vazia. Explore as publicações e marque as que você tem."), e o equivalente na Lista de desejos.
42. Como colecionador, quero o aviso de "nada encontrado", com o botão para limpar a busca e os filtros, quando a busca não achar nada nas minhas listas.
43. Como colecionador, quero que, se marcar ou desmarcar falhar, um aviso de erro explique e o botão volte ao estado de antes.
44. Como colecionador, quero que a capa que tenho continue a mesma quando o Catalog reorganizar as capas: se a capa principal chega depois e a que eu tinha marcado como principal passa a ser Variant, meu item continua apontando para a capa física que eu tenho.
45. Como colecionador, quero que uma Publication que saiu do Catalog suma das minhas listas sem aviso, e volte se for restaurada.
46. Como colecionador, quero só poder ter e querer Publications do Catalog: algo que ainda não foi importado precisa ser importado antes.

## Termos do domínio

- **Collection** (redefinida): as Publications que um usuário possui, cada uma com a capa que ele tem. Na interface, "Minha coleção", nunca só "coleção", que confunde com a Publisher Collection.
- **Wishlist** (redefinida): as Publications que um usuário quer, cada uma com a capa que ele quer, ou qualquer capa. Na interface, "Lista de desejos".
- **Catalog**, **Publication**, **Variant** e **Publisher Collection**: como no glossário.

## Fora de escopo

- Login, outros usuários e o que amigos poderão ver; compartilhar a Lista de desejos.
- Preço pago, data da compra, estado de conservação, observações e quantidade de cópias da mesma capa.
- "Lido / não lido", que fica para a cronologia (item 5).
- Estatísticas, gráficos e valor gasto.
- Itens fora do Catalog.
- Alertas de preço ou de lançamento da Lista de desejos.
- Importar a coleção da base do Notion.
- Saber quais Issues tenho a partir das Publications que tenho (fica para a cronologia).

## Questões em aberto

- Nenhuma de produto. A forma de guardar o item pela capa física, as regras de integridade entre Collection e Wishlist e o filtro "Tenho / Não tenho" sobre a busca do Catalog ficam para a spec.
