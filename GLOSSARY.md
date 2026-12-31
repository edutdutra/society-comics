# Society Comics

Um lugar para organizar quadrinhos: o que existe, o que eu tenho, o que eu quero e como as histórias se encaixam no tempo. Foco inicial em DC publicada no Brasil pela Panini.

Os termos são em inglês (é o nome usado no código); as definições, em português. Quando o termo aparece na tela, "Na interface" diz como ele é escrito lá.

## Catálogo

**Catalog**:
O conjunto de todas as Publications e Issues conhecidas pelo app, compartilhado por todos os usuários.
_Na interface_: Publicações
_Evitar_: base, acervo

**Publication**:
Um produto físico lançado no Brasil (pela Panini, inicialmente) que se pode comprar: encadernado, mensal, edição especial. Reúne uma ou mais Issues. Uma reimpressão é a mesma Publication, e uma capa variante é uma Variant dela; nenhuma das duas é uma Publication nova.
_Na interface_: Publicação
_Evitar_: edição, volume, gibi, revista

**Variant**:
Uma versão de uma Publication com outra capa e o mesmo conteúdo, vendida como produto à parte, geralmente com ISBN próprio. Pertence sempre a uma Publication, mesmo quando só a Variant é conhecida.
_Na interface_: Capa variante
_Evitar_: edição variante, versão

**Publisher Collection**:
Um agrupamento de Publications definido pela editora, como "A Saga do Batman", em que cada Publication costuma ter um número. Não é uma Series (que é a obra original) nem a Collection de um usuário.
_Na interface_: Coleção da editora (nunca só "coleção")
_Evitar_: coleção, linha, série

**Publisher**:
A editora que lança a Publication no Brasil, como a Panini. Hoje vem da fonte: a loja de uma editora só vende o que ela lança.
_Na interface_: Editora
_Evitar_: loja, fonte

**Original Publisher**:
A editora da obra original, como DC Comics. No banco fica em `editorial`, o nome do atributo na fonte.
_Na interface_: Editora original
_Evitar_: linha editorial, selo

**Issue**:
Uma edição original estrangeira, geralmente americana, como `Batman (2016) #45`. É a unidade de conteúdo; a mesma Issue pode aparecer em várias Publications, inteira ou em partes. Uma obra sem numeração (graphic novel, one-shot) é uma Issue sem número; um encadernado estrangeiro (TPB, HC) não é uma Issue, e sim um conjunto delas.
_Na interface_: Edição original (nunca só "edição")
_Evitar_: edição, número, capítulo

**Series**:
Uma série original, identificada pelo título e pelo ano de início, como `Batman (2016)`. Uma Issue é uma Series mais um número.
_Na interface_: Série
_Evitar_: volume, título, coleção

**Series Alias**:
Um nome alternativo de uma Series, geralmente a tradução usada no Brasil, como `As Aventuras do Superman (1987)` para `Adventures of Superman (1987)`. Reconhecer qualquer um dos nomes leva à mesma Series.
_Evitar_: apelido, tradução, sinônimo

**Correction**:
Um ajuste manual a um dado do Catalog que veio errado da fonte. Prevalece sobre o dado importado e sobrevive a atualizações a partir da fonte.
_Evitar_: override, edição manual

**Backfill**:
Completar pela fonte os campos que faltam numa Publication (os de `missingFields`) e as capas das Variants sem capa, sem sobrescrever nada que já tenha valor. Não é uma Correction, que é manual e prevalece sobre a fonte, nem a atualização das Publications já importadas, que traz preço, pré-venda e o resto.
_Na interface_: Completar pela loja
_Evitar_: reimportar, atualizar, recarregar

**Pending Publication**:
Uma Publication cujo "Conteúdo original" (o texto da fonte que lista as Issues) não pôde ser interpretado por inteiro. Continua pendente até receber uma Correction.
_Evitar_: incompleta, com erro

## Pessoal

**User**:
Uma pessoa que entrou no app com um Invite, com a própria Collection e Wishlist. Vê só as próprias listas.
_Na interface_: não aparece
_Evitar_: conta, perfil, membro

**Admin**:
Um User que, além do que todo User faz, cuida do app: completa Publications pela loja (Backfill), convida e remove pessoas e, no futuro, faz Corrections. O app tem sempre pelo menos um.
_Na interface_: Administrador
_Evitar_: dono, moderador, superusuário

**Invite**:
O e-mail que um Admin autorizou a entrar no app. Só quem tem Invite vira User; remover o Invite tira o acesso, mas não apaga a Collection nem a Wishlist.
_Na interface_: Convite
_Evitar_: autorização, permissão, cadastro

**Access Request**:
O registro de alguém que entrou com a conta Google sem ter Invite. Fica esperando um Admin aprovar, o que cria o Invite daquele e-mail, ou dispensar.
_Na interface_: Pedido de acesso
_Evitar_: solicitação, cadastro pendente, fila de espera

**Visitor**:
Quem navega no app sem ter entrado. Só lê o Catalog: não tem Collection, Wishlist nem ações.
_Na interface_: não aparece
_Evitar_: anônimo, convidado (confunde com Invite)

**Collection**:
As Publications que um usuário possui, cada uma com a capa que ele tem: a principal ou uma Variant. Só entra o que está no Catalog.
_Na interface_: Minha coleção
_Evitar_: acervo, estante, coleção (sozinho, confunde com a Publisher Collection)

**On Order**:
Um item da Collection já comprado que ainda não chegou, como uma pré-venda encomendada. Já faz parte da Collection; deixa de estar a caminho quando chega.
_Na interface_: A caminho
_Evitar_: encomendado, pedido, comprado

**Wishlist**:
As Publications que um usuário quer ter, cada uma com a capa que ele quer, ou qualquer capa. Só entra o que está no Catalog.
_Na interface_: Lista de desejos
_Evitar_: lista de compras, desejados

**Followed Collection**:
Uma Publisher Collection que um usuário acompanha: os números dela que ele quer entram na Wishlist dele, inclusive os que chegarem ao Catalog depois. Não é a Collection do usuário nem a Publisher Collection em si.
_Na interface_: Coleção acompanhada
_Evitar_: coleção seguida, assinatura, coleção favorita
