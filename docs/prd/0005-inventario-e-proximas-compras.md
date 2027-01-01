# PRD 0005: Inventário e próximas compras

**Status:** em andamento
**Spec:** [0005](../specs/0005-inventario-e-proximas-compras.md)
**Issues:** [#91](https://github.com/edutdutra/society-comics/issues/91), [#92](https://github.com/edutdutra/society-comics/issues/92), [#93](https://github.com/edutdutra/society-comics/issues/93), [#94](https://github.com/edutdutra/society-comics/issues/94), [#95](https://github.com/edutdutra/society-comics/issues/95), [#96](https://github.com/edutdutra/society-comics/issues/96), [#97](https://github.com/edutdutra/society-comics/issues/97), [#98](https://github.com/edutdutra/society-comics/issues/98)

## Problema

A Collection só sabe se eu tenho ou não tenho uma Publication. Mas boa parte do que eu compro ainda não chegou: uma pré-venda da Panini leva meses entre a compra e a entrega, e uma compra no site leva dias. Hoje, ou marco "Tenho" antes da hora, ou fico sem registro do que já paguei. Aí corro o risco de comprar de novo o que está a caminho.

Também não consigo acompanhar as coleções da editora que eu sigo. Para saber qual número comprar a seguir em A Saga do Batman, tenho que filtrar "Publicações" pela coleção e conferir número por número. E, quando sai um número novo, nada me avisa de que eu o quero.

## Solução

**A caminho.** Um item da Collection pode estar "A caminho": já comprado e ainda não chegou. Ele aparece em "Minha coleção" com o selo "A caminho" e conta como "Tenho". Quando chega, toco em "Chegou" e ele vira "Tenho" normal.

**Modo compra.** Na hora de uma compra, ligo o "Modo compra" no menu do cabeçalho. Enquanto ele está ligado, o "Tenho" de cada cartão vira "A caminho", e posso marcar várias Publications seguidas. Uma faixa no topo lembra que o modo está ligado e o desliga. "Tenho" numa Publication em pré-venda já entra como "A caminho" mesmo sem o modo, porque ela ainda não pode ter chegado.

**Coleção acompanhada.** Posso acompanhar uma coleção da editora. Ao acompanhar, escolho querer todos os números que me faltam ou só os próximos, depois do maior que tenho. Esses números entram na Lista de desejos como desejos comuns, e os que forem importados depois entram sozinhos.

**Próxima compra.** Um filtro da Lista de desejos mostra, para cada coleção da editora da lista, acompanhada ou não, o desejo de menor número: o próximo a comprar.

## Histórias de usuário

### A caminho

1. Como colecionador, quero registrar uma Publication que comprei e ainda não chegou como "A caminho", para não comprá-la de novo.
2. Como colecionador, quero que um item a caminho apareça em "Minha coleção", com o selo "A caminho", porque ele já é meu.
3. Como colecionador, quero que um item a caminho conte como "Tenho" no filtro "Tenho / Não tenho" de "Publicações", para que ele não apareça entre o que me falta.
4. Como colecionador, quero ver de relance, em qualquer cartão, que uma Publication está a caminho: o "Tenho" aparece ligado, com o ícone de caminhão no lugar do livro.
5. Como colecionador, quero que "Tenho" numa Publication em pré-venda a registre como "A caminho" sozinho, porque uma pré-venda ainda não pode ter chegado.
6. Como colecionador, quero trocar cada capa entre "Tenho" e "A caminho" na página da Publication, para corrigir um item que marquei errado.
7. Como colecionador, quero que registrar "A caminho" numa capa que eu queria tire o desejo, como o "Tenho" faz, porque eu já a comprei.
8. Como colecionador, quero que registrar "A caminho" no cartão da Lista de desejos registre a compra: a capa entra em "Minha coleção" como a caminho, o desejo sai, e o aviso traz "Desfazer".
9. Como colecionador, quero que desmarcar o "Tenho" de um item a caminho o tire da coleção, como qualquer item, com "Desfazer".

### Confirmar a chegada

10. Como colecionador, quero tocar em "Chegou" no cartão de um item a caminho em "Minha coleção", para registrar que ele chegou.
11. Como colecionador, quero também confirmar a chegada na página da Publication, em cada capa a caminho.
12. Como colecionador, quero que "Chegou" não peça confirmação e que o aviso traga "Desfazer", que o devolve a "A caminho".
13. Como colecionador, quero filtrar "Minha coleção" por "A caminho", para ver só o que falta chegar e combinar com a busca e os outros filtros.
14. Como colecionador, quero que a chegada não mude a ordem "adicionadas por último" de "Minha coleção": a data que conta é a da compra.

### Modo compra

15. Como colecionador, quero ligar um "Modo compra" antes de uma compra, para marcar várias Publications seguidas que já entram como "A caminho".
16. Como colecionador, quero que, com o modo ligado, o "Tenho" dos cartões e da página da Publication vire "A caminho", com o ícone de caminhão e a dica "Comprei, está a caminho".
17. Como colecionador, quero ver, enquanto o modo está ligado, uma faixa no topo das páginas ("Modo compra ligado: o que você marcar entra como A caminho") com o botão "Desligar", para não esquecê-lo ligado.
18. Como colecionador, quero ligar e desligar o modo pelo menu do cabeçalho.
19. Como colecionador, quero que o modo fique ligado até eu desligar, só no aparelho em que eu o liguei: ligar no celular durante uma compra não muda o computador.

### Acompanhar uma coleção da editora

20. Como colecionador, quero acompanhar uma coleção da editora, para querer os números dela sem marcar um por um.
21. Como colecionador, quero o botão "Acompanhar coleção" na seção "Mais de {coleção}" da página da Publication e no topo de "Publicações" quando o filtro "Coleção da editora" está escolhido.
22. Como colecionador, quero escolher, ao acompanhar, entre "Todas que faltam" e "Só as próximas" (depois do maior número que tenho), para não ganhar desejos antigos de uma coleção que comecei pelo meio.
23. Como colecionador, quero que os números escolhidos entrem na Lista de desejos como desejos comuns, de qualquer capa, sem contar os que tenho ou que estão a caminho.
24. Como colecionador, quero que os números importados depois numa coleção que acompanho entrem sozinhos na minha Lista de desejos.
25. Como colecionador, quero que tirar um desses desejos tire só aquele número, e que ele não volte sozinho.
26. Como colecionador, quero deixar de acompanhar uma coleção pelo mesmo botão ("Deixar de acompanhar"), mantendo os desejos que já entraram.
27. Como colecionador, quero que, ao marcar "Tenho", "A caminho" ou "Chegou" num número de uma coleção que não acompanho, da qual já tenho pelo menos dois números, o aviso sugira "Acompanhar {coleção}?".
28. Como colecionador, quero que ignorar a sugestão seja só deixar o aviso sumir, sem nenhuma pergunta a mais.
29. Como colecionador, quero ver, num filtro da Lista de desejos, quais coleções acompanho.
30. Como colecionador, quero poder acompanhar uma coleção da editora em que nenhuma Publication tem número (só com "Todas que faltam", porque sem número não há "próximas"). Sem número, ela não entra na próxima compra.

### Próxima compra

31. Como colecionador, quero um filtro "Próxima compra" na Lista de desejos, que mostra um cartão por coleção da editora da lista, acompanhada ou não, para saber o que comprar a seguir. Os desejos sem coleção ou sem número ficam de fora.
32. Como colecionador, quero que a próxima compra de cada coleção seja o desejo de menor número: um número que tirei da Lista de desejos, ou que não entrou por "Só as próximas", nunca aparece.
33. Como colecionador, quero que uma pré-venda possa ser a próxima compra, porque dá para encomendá-la.
34. Como colecionador, quero que uma coleção sem desejos pendentes não apareça na próxima compra.
35. ~~Como colecionador, quero, sem coleções acompanhadas, um aviso no filtro "Próxima compra" que explique como acompanhar uma coleção.~~ Saiu na implementação (#97): a próxima compra vale para todas as coleções da Lista de desejos, então não depende de acompanhar.

### Erros e bordas

36. Como colecionador, quero que, se registrar "A caminho", "Chegou" ou acompanhar falhar, um aviso de erro explique e a tela volte ao estado de antes.
37. Como colecionador, quero que "Chegou" num item que já chegou, ou que saiu da coleção em outro aparelho, não dê erro e mostre o estado atual.
38. Como colecionador, quero que uma Publication de uma coleção acompanhada que saiu do Catalog suma da Lista de desejos, como hoje, e volte se for restaurada.
39. Como Visitor, quero navegar sem ver "Modo compra", "Acompanhar coleção", "Chegou" nem os filtros novos, que são de quem entrou.

## Termos do domínio

- **On Order** (novo): um item da Collection já comprado que ainda não chegou. Conta como da Collection. Na interface, "A caminho".
- **Followed Collection** (novo): uma Publisher Collection que um User acompanha. Os números dela entram como desejos na Wishlist dele, inclusive os importados depois. Na interface, "Coleção acompanhada".
- **Collection**, **Wishlist**, **Publication**, **Variant**, **Publisher Collection**, **User** e **Visitor**: como no glossário.
- "Modo compra" e "Próxima compra" são da tela: o modo muda o que o "Tenho" faz, e a próxima compra é um filtro da Wishlist. Nenhum dos dois é um termo do domínio.

## Fora de escopo

- Preço pago, loja, número do pedido, previsão de entrega e rastreio.
- Avisos de lançamento ou de chegada, por e-mail ou no app.
- Uma página própria de coleções acompanhadas.
- Lido ou não lido, que fica para a cronologia (item 5).
- Ver as coleções acompanhadas e os itens a caminho dos amigos (item 9).
- Quantidade de cópias da mesma capa e estado de conservação.

## Questões em aberto

- Se os desejos sem coleção ou sem número devem entrar na próxima compra. Por ora ficam de fora; anotado no ROADMAP, em "Fora do roadmap por enquanto".
- Nenhuma outra de produto. Como guardar o estado do item, o modo no aparelho, os números já recusados de uma coleção acompanhada e a entrada automática dos números importados depois ficam para a spec.
