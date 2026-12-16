# PRD 0001: Importador do Catalog a partir de URLs da Panini

**Status:** em andamento
**Spec:** [0001](../specs/0001-importador-panini.md)
**Issues:** [#1](https://github.com/edutdutra/society-comics/issues/1), [#2](https://github.com/edutdutra/society-comics/issues/2), [#3](https://github.com/edutdutra/society-comics/issues/3), [#4](https://github.com/edutdutra/society-comics/issues/4), [#5](https://github.com/edutdutra/society-comics/issues/5), [#6](https://github.com/edutdutra/society-comics/issues/6), [#7](https://github.com/edutdutra/society-comics/issues/7)

## Problema

O Catalog está vazio, e montá-lo à mão é inviável: cada Publication tem ISBN, preço, páginas, acabamento, data de lançamento, autores e uma lista de Issues que ela reúne. A Panini já publica tudo isso no site, mas misturado com o que não me interessa (são quase 900 produtos só na DC), e o "Conteúdo original", de onde saem as Issues, é texto livre, cheio de variações e erros de digitação.

Quero trazer para o Catalog, com pouco esforço, só as Publications que me interessam, e chegar com as Issues já reconhecidas. Também quero saber o que ficou mal interpretado.

## Solução

Um comando no terminal recebe uma URL da Panini copiada do navegador:

- **URL de produto:** importa aquela Publication.
- **URL de listagem** (categoria, subcategoria ou busca, com os filtros do site, inclusive coleção): importa todas as Publications do resultado, em todas as páginas.

Antes de gravar, o comando mostra quantas Publications encontrou, quantas já existem no Catalog e quantas vai importar, e espera confirmação.

A importação **só adiciona**: uma Publication que já está no Catalog é ignorada, e nada é atualizado nem removido. Atualizar Publications já importadas é outra funcionalidade (ver roadmap).

Cada Publication nova chega com:

- os dados do produto: título, ISBN, coleção da Panini, número na coleção, páginas, acabamento, data de lançamento, autores, se está em pré-venda;
- o endereço da capa no site da Panini (a imagem não é copiada);
- o preço, com a data em que foi visto, como o primeiro registro de um histórico;
- o "Conteúdo original" interpretado em Issues, cada uma numa Series, e o texto original guardado.

Quando o "Conteúdo original" não pode ser interpretado por inteiro (está vazio, cita um encadernado estrangeiro ou usa um formato desconhecido), a Publication entra mesmo assim, com as Issues que deu para reconhecer, e fica **pendente** até receber uma Correction.

No fim, o comando mostra um relatório com as Publications novas, as que já existiam, as pendentes (com o trecho que não foi interpretado), as importadas em pré-venda e as que falharam.

## Histórias de usuário

### Importar

1. Como mantenedor, quero colar a URL de um produto da Panini num comando, para importar aquela Publication sem digitar nada.
2. Como mantenedor, quero colar a URL de uma categoria ou subcategoria (ex.: Universo Batman), para importar tudo o que ela lista.
3. Como mantenedor, quero colar a URL de uma busca do site (ex.: `?q=batman`), para importar o resultado da busca.
4. Como mantenedor, quero colar uma URL de listagem filtrada por coleção (ex.: todos os volumes de "A Saga do Batman"), para importar uma coleção inteira de uma vez.
5. Como mantenedor, quero colar uma URL de listagem filtrada por ano, mês, encadernação, categoria editorial, faixa etária, tipo de publicação ou preço, inclusive com mais de um valor num mesmo filtro, para importar exatamente o que vi no site.
6. Como mantenedor, quero que a importação de uma listagem traga todas as páginas do resultado, independentemente da página e da ordenação da URL, para não importar só os 12 primeiros itens.
7. Como mantenedor, quero que a URL funcione com ou sem parâmetros de rastreamento (`utm_*`), barra no final ou caminho de categoria antes do produto, para colar o endereço como ele veio.
8. Como mantenedor, quero ver, antes de gravar, quantas Publications foram encontradas, quantas já existem e quantas serão importadas, e confirmar, para não importar algo que não esperava.
9. Como mantenedor, quero poder desistir na confirmação sem que nada seja gravado.
10. Como mantenedor, quero importar qualquer produto da Panini, não só os da DC, porque o foco na DC é só o meu interesse inicial.
11. Como mantenedor, quero importar Publications esgotadas, porque são justamente as que procuro para completar a Collection.
12. Como mantenedor, quero importar Publications em pré-venda e vê-las marcadas assim, para poder colocá-las na Wishlist e saber que a data e o preço ainda podem mudar.

### O que vira Publication

> As histórias 13 e 14 foram substituídas pelo [PRD 0002](0002-navegar-e-buscar-no-catalog.md): uma capa variante é uma Variant da Publication, e uma reimpressão é a mesma Publication.

13. Como mantenedor, quero que cada capa variante seja uma Publication separada, para registrar na Collection exatamente qual delas tenho.
14. Como mantenedor, quero que uma reimpressão seja uma Publication separada da original, e que a original continue no Catalog mesmo depois de sair do site da Panini.
15. Como mantenedor, quero que um box seja uma Publication comum, que reúne as Issues de todos os títulos dentro dele.

### Só adicionar

16. Como mantenedor, quero que uma Publication que já está no Catalog seja ignorada numa nova importação, para que nada que eu já tenha seja sobrescrito.
17. Como mantenedor, quero que nenhuma Publication seja removida do Catalog por ter sumido do site da Panini.
18. Como mantenedor, quero importar uma listagem que mistura Publications novas e já existentes e ver só as novas serem gravadas.

### Issues e Series

19. Como mantenedor, quero que o "Conteúdo original" vire uma lista de Issues, cada uma ligada à sua Series, para depois navegar e montar a cronologia por Issue.
20. Como mantenedor, quero que a mesma Issue, citada em duas Publications, seja reconhecida como uma só Issue no Catalog.
21. Como mantenedor, quero que intervalos (`45-50`), listas (`61-63, 66-69`, `24/27`, `7 e 8`) e várias Series na mesma Publication (`Batman (2016) 45; DC Nation (2018) 0`) sejam reconhecidos, seja qual for o separador.
22. Como mantenedor, quero que Annuals e Specials sejam reconhecidos como Issues da Series correspondente.
23. Como mantenedor, quero que uma parte de Issue (`Detective Comics (2016) 1082 (I)`) seja reconhecida como a própria Issue.
24. Como mantenedor, quero que uma obra sem numeração (`Batman: The World`) seja reconhecida como uma Issue sem número.
25. Como mantenedor, quero que conteúdo original de fora dos EUA (ex.: um mangá do Batman) também vire Issue.
26. Como mantenedor, quero que a formatação do texto da Panini (HTML, espaços especiais, travessões, aspas tipográficas, pontuação sobrando) não atrapalhe o reconhecimento.

### Pendentes

27. Como mantenedor, quero que uma Publication cujo "Conteúdo original" não pôde ser interpretado por inteiro seja importada mesmo assim, com as Issues que deu para reconhecer, para não perder o resto dos dados.
28. Como mantenedor, quero que uma Publication que cita um encadernado estrangeiro (`Wayne Family Adventures TPB 1`) fique pendente, porque um encadernado não é uma Issue.
29. Como mantenedor, quero que uma Publication com "Conteúdo original" vazio fique pendente.
30. Como mantenedor, quero que o texto original do "Conteúdo original" fique guardado, para corrigir a Publication depois sem voltar ao site.

### Relatório e falhas

31. Como mantenedor, quero ver no fim um relatório com as Publications novas, as já existentes, as pendentes (com o trecho não interpretado), as importadas em pré-venda e as que falharam, para saber o que precisa de atenção.
32. Como mantenedor, quero que a falha em um produto (erro da Panini, dado ilegível) não impeça a importação dos outros, e que ele apareça no relatório com o motivo.
33. Como mantenedor, quero rodar o mesmo comando de novo depois de uma falha e importar só o que faltou, já que o que entrou é ignorado.
34. Como mantenedor, quero que um produto sem algum dado (ex.: sem ISBN) seja importado com o que tiver, e que a lacuna apareça no relatório.

### Erros de entrada

35. Como mantenedor, quero um erro claro, sem nada gravado, quando a URL não é da Panini.
36. Como mantenedor, quero um erro claro, sem nada gravado, quando a URL tem um filtro que o importador não sabe traduzir (ex.: `author`), em vez de importar algo diferente do que vi no site.
37. Como mantenedor, quero um erro claro quando a URL não leva a um produto nem a uma listagem (página inexistente, página institucional, link para fora da loja).
38. Como mantenedor, quero um aviso, sem nada para confirmar, quando a listagem não tem nenhum resultado ou quando tudo o que ela lista já está no Catalog.
39. Como mantenedor, quero um erro claro quando a Panini está fora do ar ou recusa as requisições, sem que fique uma importação pela metade sem relatório.

### Restrições

40. Como mantenedor, quero que a sinopse da Panini não seja importada, por causa da restrição de reprodução dos termos da Panini.
41. Como mantenedor, quero que a capa seja guardada só como endereço da imagem no site da Panini, sem cópia, para não reproduzir a imagem.

## Termos do domínio

- **Catalog**, **Publication**, **Issue**: usados como no glossário. Issue foi ampliada nesta conversa: inclui conteúdo de fora dos EUA e obras sem número, e não inclui encadernados estrangeiros.
- **Series** (novo): a série original identificada por título e ano de início, como `Batman (2016)`.
- **Correction**: citada só porque as Publications pendentes esperam por uma. Criar Corrections fica fora deste PRD.
- **Pending Publication** (novo): Publication cujo "Conteúdo original" não pôde ser interpretado por inteiro.
- "Conteúdo original": nome do campo da Panini com o texto livre que lista as Issues de uma Publication. É dado de origem, não termo do domínio.

## Fora de escopo

- Atualizar Publications já importadas (data de pré-venda, preço, histórico de preço) e respeitar Corrections nessa atualização: item próprio do roadmap.
- Criar Corrections, inclusive para resolver as Publications pendentes: item próprio do roadmap.
- Remover Publications do Catalog.
- Importar pelo app (botão, página) ou de forma agendada; importar por lista de ISBNs ou por código de coleção.
- Importar a sinopse; baixar ou copiar capas.
- Fundir Series duplicadas por erro de digitação ou por nome em português (`Teen Titas Go! (2013)`, `As Aventuras Do Superman (1987)`) ou detectá-las automaticamente.
- Guardar que uma Issue aparece só em parte numa Publication.
- Ligar uma reimpressão à Publication original.
- Histórico das importações feitas.

## Questões em aberto

- **Reimpressão:** como ligar uma reimpressão à Publication original, e se isso importa para Collection e Wishlist. O site parece trocar o produto original pela reimpressão (SKU com sufixo `R`), mas isso não está confirmado.
- **Identidade da Publication:** o que define que uma Publication "já existe" quando o produto não tem ISBN (há casos raros). Fica para a spec.
- **Filtro de coleção:** a API da Panini não aceita o nome da coleção que o site põe na URL, só o código da coleção. A tradução fica para a spec.
- **Falhas de leitura:** a API da Panini falha ao devolver os atributos extras (ISBN, "Conteúdo original", autores) de cerca de 11% dos produtos. O contorno fica para a spec.
