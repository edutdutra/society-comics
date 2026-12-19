# PRD 0002: Navegar e buscar no Catalog

**Status:** aprovado
**Spec:** [0002](../specs/0002-navegar-e-buscar-no-catalog.md)
**Issues:** [#20](https://github.com/edutdutra/society-comics/issues/20), [#21](https://github.com/edutdutra/society-comics/issues/21), [#22](https://github.com/edutdutra/society-comics/issues/22), [#23](https://github.com/edutdutra/society-comics/issues/23), [#24](https://github.com/edutdutra/society-comics/issues/24), [#25](https://github.com/edutdutra/society-comics/issues/25), [#26](https://github.com/edutdutra/society-comics/issues/26), [#27](https://github.com/edutdutra/society-comics/issues/27), [#28](https://github.com/edutdutra/society-comics/issues/28), [#29](https://github.com/edutdutra/society-comics/issues/29)

## Problema

O importador já enche o Catalog, mas só dá para ver o que há nele consultando o banco. Não consigo conferir se uma Publication existe, passear pelas capas, nem responder à pergunta que o site da Panini não responde: em qual Publication brasileira saiu `Batman (2016) #45`?

Além disso, o Catalog trata cada capa variante e cada reimpressão como uma Publication nova. Numa lista, o mesmo quadrinho apareceria várias vezes.

O app também ainda não tem interface: só uma página com título e slogan, sem identidade visual nem componentes. As telas das próximas funcionalidades dependem dessa base.

## Solução

A página inicial passa a ser **Publicações**: uma busca no topo, filtros e as capas, em páginas numeradas. Um único campo de busca encontra pelo título, coleção da editora, autor, ISBN ou edição original. Cada capa leva à **página da publicação**, com os dados, as capas variantes e as edições originais que ela reúne. Clicar numa edição original mostra em que outras publicações ela saiu.

Tudo é só leitura e funciona em computador, tablet e celular, em pé ou deitado.

Antes das telas vêm três preparações:

- **Variantes e reimpressões:** uma capa variante passa a ser uma Variant dentro da Publication, e uma reimpressão passa a ser a mesma Publication.
- **Design system:** a identidade visual do app, definida a partir de referências que vamos buscar juntos.
- **Fundação do front:** o design system em código, com os componentes básicos, a estrutura comum das páginas e as convenções do front.

## Histórias de usuário

### Variantes e reimpressões

Substituem as histórias 13 e 14 do [PRD 0001](0001-importador-panini.md).

1. Como mantenedor, quero que uma capa variante entre como Variant da Publication correspondente, para o mesmo quadrinho não aparecer várias vezes.
2. Como mantenedor, quero que cada Variant guarde a própria capa e o que a identifica na loja, para depois registrar na Collection exatamente qual tenho. ISBN e preço da Variant não interessam: o preço é o mesmo da capa principal.
3. Como mantenedor, quero que, ao importar uma Variant de uma Publication que já está no Catalog, ela seja acrescentada sem mudar o resto da Publication.
4. Como mantenedor, quero que uma Variant cuja Publication a Panini não vende mais seja importada mesmo assim, e que a Publication exista só com ela.
5. Como mantenedor, quero que, se o produto com a capa principal aparecer depois, ele complete essa Publication em vez de criar outra.
6. Como mantenedor, quero que a reimpressão de uma Publication que já está no Catalog seja ignorada e apareça no relatório como já existente.
7. Como mantenedor, quero que uma reimpressão seja importada como a Publication quando a original não está no Catalog, porque a Panini costuma deixar só a reimpressão no site.
8. Como mantenedor, quero que uma Variant ou reimpressão que já está no Catalog seja ignorada numa nova importação.
9. Como mantenedor, quero ver no plano e no relatório da importação quantas Variants serão e foram acrescentadas, separadas das Publications novas.

### Base visual

10. Como mantenedor, quero reunir referências e definir um design system (cores, tipografia, espaçamentos e aparência dos componentes), para todas as telas parecerem o mesmo app.
11. Como mantenedor, quero que o design system trate as capas como o destaque das telas.
12. Como mantenedor, quero uma base de front com os componentes e a estrutura de página que estas telas usam, para as próximas funcionalidades não começarem do zero.
13. Como mantenedor, quero as convenções do front (bibliotecas, organização e componentes) escritas no CLAUDE.md, para todo código novo segui-las.

### Navegar

14. Como leitor, quero abrir o app e já ver as publicações, para começar sem passar por outra tela.
15. Como leitor, quero ver cada publicação pela capa e pelo título, para reconhecê-la rápido.
16. Como leitor, quero que uma publicação sem capa, ou cuja capa não carregou, mostre uma imagem padrão no mesmo espaço e tamanho, para a lista não se desarrumar.
17. Como leitor, quero ver na lista quais publicações estão em pré-venda, quais estão pendentes e quantas capas cada uma tem, quando tem mais de uma.
18. Como leitor, quero uma publicação por item na lista, com a capa principal, mesmo que ela tenha variantes.
19. Como leitor, quero páginas numeradas, para o navegador nunca carregar o Catalog inteiro e eu poder pular para qualquer parte.
20. Como leitor, quero ver quantas publicações foram encontradas.
21. Como leitor, quero ver primeiro os lançamentos mais recentes, com as pré-vendas no topo, e poder ordenar por título ou por número na coleção da editora.
22. Como leitor, quero usar o app no computador, no tablet e no celular, em pé ou deitado, com a lista adaptada ao espaço.

### Buscar

23. Como leitor, quero um único campo de busca que procure no título, na coleção da editora e nos autores, para não escolher antes onde procurar.
24. Como leitor, quero buscar pelo ISBN da capa principal e chegar à publicação.
25. Como leitor, quero buscar uma edição original (`Batman (2016) 45`) e ver as publicações que a reúnem, cada uma com a linha "Contém Batman (2016) #45", para saber onde ela saiu no Brasil.
26. Como leitor, quero buscar por uma série original e ver as publicações que reúnem edições dela.
27. Como leitor, quero que a busca ignore acentos e maiúsculas, para achar "Titãs" digitando "titas".
28. Como leitor, quero ver primeiro o resultado mais parecido com o que digitei.

### Filtrar

29. Como leitor, quero filtrar por coleção da editora, ano de lançamento, encadernação e linha editorial (DC, Marvel…).
30. Como leitor, quero ver só as publicações em pré-venda.
31. Como mantenedor, quero ver só as publicações pendentes, para saber o que precisa de Correction.
32. Como leitor, quero combinar filtros entre si e com a busca.
33. Como leitor, quero que os filtros ofereçam só valores que existem no Catalog.
34. Como leitor, quero que busca, filtros, ordem e página fiquem no endereço, para voltar ao mesmo lugar, favoritar ou compartilhar.

### Ver uma publicação

35. Como leitor, quero ver capa, título, data de lançamento, preço com a data em que foi visto, páginas, encadernação, autores, coleção da editora e número nela.
36. Como leitor, quero que um dado ausente apareça como "não informado", para não confundir falta de dado com erro.
37. Como leitor, quero ver as capas variantes de uma publicação.
38. Como leitor, quero que, se só uma variante for conhecida, a capa dela seja a principal.
39. Como leitor, quero ver as edições originais que a publicação reúne, na ordem em que aparecem nela.
40. Como leitor, quero clicar numa edição original e ver as publicações que a reúnem.
41. Como leitor, quero um link para o produto no site da Panini.
42. Como leitor, quero um aviso quando a publicação está pendente, com os trechos do "Conteúdo original" que não foram interpretados, para saber que a lista de edições pode estar incompleta.

### Vazios e erros

43. Como leitor, quero um aviso quando nada for encontrado, com um botão para limpar a busca e os filtros.
44. Como leitor, quero um aviso quando o Catalog ainda não tem nenhuma publicação. A interface não fala do importador, que é ferramenta interna de quem mantém o app.
45. Como leitor, quero a página de "não encontrado" ao abrir uma publicação que não existe.
46. Como leitor, quero uma mensagem de erro com "tentar de novo" quando os dados não puderem ser carregados.
47. Como leitor, quero que um endereço com filtro ou página inválidos não quebre a tela.

### Restrições

48. Como mantenedor, quero que as capas sejam carregadas do site da Panini, sem cópia, e que a sinopse não apareça, por causa dos termos da Panini.

## Termos do domínio

- **Catalog**: na interface, "Publicações".
- **Publication** (redefinida): uma reimpressão é a mesma Publication, e uma capa variante não é uma Publication nova.
- **Variant** (novo): outra capa de uma Publication, com o mesmo conteúdo.
- **Publisher Collection** (novo): o agrupamento da editora, como "A Saga do Batman". Na interface, "Coleção da editora".
- **Issue** e **Series**: na interface, "Edição original" e "Série".
- **Pending Publication** e **Correction**: como no glossário.

## Fora de escopo

- Páginas de Série e de Edição original.
- Importar, corrigir ou editar qualquer dado pela interface.
- Collection e Wishlist, inclusive marcar qual Variant eu tenho.
- Mostrar o ISBN na tela.
- Distinguir a primeira tiragem de uma reimpressão, ou guardar os dados da reimpressão ignorada.
- Login, acesso para amigos e o que eles poderão ver das capas.
- Deploy: o app continua rodando só local.
- Componentes que estas duas páginas não usam.

## Questões em aberto

- **Design system:** faltam as referências. Elas decidem também se haverá tema claro e escuro e como será a imagem padrão de capa. É uma tarefa própria, que vem antes da fundação do front.
