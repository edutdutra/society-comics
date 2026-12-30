# PRD 0004: Login e acesso para amigos

**Status:** aprovado
**Spec:** [0004](../specs/0004-login-e-acesso-para-amigos.md)
**Issues:** [#72](https://github.com/edutdutra/society-comics/issues/72), [#73](https://github.com/edutdutra/society-comics/issues/73), [#74](https://github.com/edutdutra/society-comics/issues/74), [#75](https://github.com/edutdutra/society-comics/issues/75), [#76](https://github.com/edutdutra/society-comics/issues/76), [#77](https://github.com/edutdutra/society-comics/issues/77), [#78](https://github.com/edutdutra/society-comics/issues/78)

## Problema

O app só sabe de uma pessoa: eu. A Collection e a Wishlist já nascem ligadas a um User ([ADR 0001](../adr/0001-catalogo-compartilhado-dados-pessoais-por-usuario.md)), mas ninguém entra no app: ele supõe que quem está usando sou eu. Não dá para os amigos terem a própria coleção, e qualquer pessoa com acesso ao app pode usar o "Completar pela loja", que gasta requisições à Panini e mexe no Catalog de todos.

## Solução

O app passa a ter três níveis de acesso:

- **Visitor**, quem não entrou: navega e busca em "Publicações" e abre a página de cada Publication, com as capas, mas não vê nenhuma ação nem as páginas pessoais.
- **User**, quem entrou: tem a própria "Minha coleção" e "Lista de desejos", que só ele vê.
- **Admin**, um User que também cuida do app: usa o "Completar pela loja" e gerencia quem pode entrar.

Entra-se com a conta Google, e só quem tem **Invite** vira User. Quem entra com Google sem convite continua Visitor e gera um **Access Request**, que um Admin aprova ou dispensa. Os convites, os pedidos de acesso e os Admins ficam numa página "Pessoas", só para Admin.

Eu sou o primeiro Admin: um comando no terminal libera o meu e-mail como Admin, e eu herdo a Collection e a Wishlist que já marquei.

As capas continuam vindo direto da Panini e aparecem para todos, inclusive para o Visitor. A sinopse continua sem aparecer para ninguém.

## Histórias de usuário

### Visitor

1. Como Visitor, quero navegar, buscar, filtrar e ordenar em "Publicações" sem entrar, para conhecer o Catalog antes de ter acesso.
2. Como Visitor, quero abrir a página de uma Publication e ver as capas, inclusive as variantes.
3. Como Visitor, quero não ver "Tenho" nem "Quero" nos cartões e na página da Publication, nem o filtro "Tenho / Não tenho", porque não tenho Collection nem Wishlist.
4. Como Visitor, quero ver "Entrar" no cabeçalho, no lugar dos links de "Minha coleção" e "Lista de desejos".
5. Como Visitor, quero, ao abrir o endereço de "Minha coleção" ou "Lista de desejos", ser levado à tela de entrar e, depois de entrar, voltar à página que tentei abrir.
6. Como Visitor, quero não ver "Completar pela loja".

### Entrar e sair

7. Como amigo convidado, quero entrar com a minha conta Google, sem criar senha.
8. Como User, quero continuar logado por cerca de 30 dias, com o prazo renovado a cada uso, para não precisar entrar toda hora.
9. Como User, quero ver a foto e o nome da minha conta Google no cabeçalho, com um menu que tem "Sair".
10. Como User, quero sair e voltar a ser Visitor no aparelho em que estou.
11. Como User, quero que, se entrar falhar (cancelei no Google, a conexão caiu), um aviso explique e eu continue como Visitor.

### Sem convite

12. Como pessoa sem convite, quero, ao entrar com Google, ver "Seu acesso ainda não foi liberado. Quem administra o app já pode ver seu pedido", com o e-mail com que tentei entrar, e continuar como Visitor.
13. Como pessoa sem convite, quero que tentar de novo antes da aprovação não crie outro pedido, só atualize a data do que já existe.
14. Como pessoa que teve o pedido aprovado, quero, na próxima vez que clicar em "Entrar", já ser User, sem passo extra.

### Dados de cada User

15. Como User, quero ter a minha própria Collection e Wishlist, começando vazias.
16. Como User, quero ver e mudar só as minhas listas: nenhum outro User, nem um Admin, vê a minha Collection ou Wishlist.
17. Como User, quero que "Tenho" e "Quero" em "Publicações" e na página da Publication reflitam as minhas listas, não as de outra pessoa.

### Admin

18. Como Admin, quero ver "Pessoas" no menu do cabeçalho; um User comum não vê esse item.
19. Como Admin, quero que só eu e os outros Admins vejam "Completar pela loja".
20. Como Admin, quero ver na página "Pessoas" os Invites, cada um com o e-mail e se a pessoa já entrou (com nome e foto, se já entrou).
21. Como Admin, quero convidar digitando um e-mail, para dar acesso a alguém antes que a pessoa tente entrar.
22. Como Admin, quero, ao convidar, uma dica de que o e-mail tem que ser exatamente o da conta Google da pessoa.
23. Como Admin, quero que convidar um e-mail que já tem Invite não crie outro.
24. Como Admin, quero ver os Access Requests numa seção "Pedidos de acesso", com o nome, a foto, o e-mail e a data da última tentativa de cada pessoa.
25. Como Admin, quero "Aprovar" um Access Request com um clique, o que cria o Invite daquele e-mail e tira o pedido da lista.
26. Como Admin, quero "Dispensar" um Access Request de quem não quero aprovar, como um estranho que achou o endereço, para ele sumir da lista; se a pessoa tentar de novo, o pedido volta.
27. Como Admin, quero remover o acesso de alguém: a pessoa sai na hora, volta a ser Visitor e não entra mais.
28. Como Admin, quero que remover o acesso não apague a Collection nem a Wishlist da pessoa, e que um novo Invite para o mesmo e-mail devolva tudo.
29. Como Admin, quero tornar outro User Admin e tirar esse papel dele, para não ser o único a cuidar do app.
30. Como Admin, quero não poder remover o meu próprio acesso nem tirar o meu próprio papel de Admin: outro Admin precisa fazer isso, e o app nunca fica sem Admin.
31. Como Admin, quero que, se uma ação na página "Pessoas" falhar, um aviso de erro explique e a lista continue como estava.

### O dono

32. Como dono do app, quero liberar o meu e-mail como Admin por um comando no terminal, para começar sem depender de ninguém, e usar o mesmo comando se o app ficar sem Admin que consiga entrar.
33. Como dono do app, quero que esse comando me faça herdar a Collection e a Wishlist que marquei antes do login, sem migrar nada à mão.

### Permissões

34. Como dono do app, quero que o app recuse uma ação de quem não pode fazê-la, mesmo que a pessoa a chame sem passar pela tela: Visitor não marca nada, User comum não completa pela loja nem gerencia pessoas.
35. Como User, quero que, se o meu acesso for removido enquanto uso o app, a próxima ação falhe com um aviso e eu volte a ser Visitor.

## Termos do domínio

- **User** (redefinido): quem entrou no app com um Invite, com a própria Collection e Wishlist.
- **Admin** (novo): um User que também cuida do app (Backfill, convites e, no futuro, Corrections). Na interface, "Administrador".
- **Invite** (novo): o e-mail que um Admin autorizou a entrar. Na interface, "Convite".
- **Access Request** (novo): o registro de quem entrou com Google sem Invite, à espera de um Admin. Na interface, "Pedido de acesso".
- **Visitor** (novo): quem navega sem ter entrado; só lê o Catalog.
- **Catalog**, **Publication**, **Variant**, **Collection**, **Wishlist** e **Backfill**: como no glossário.

## Fora de escopo

- Deploy: o app continua rodando só local. Vira um item próprio do [ROADMAP](../ROADMAP.md), logo depois deste.
- Recursos sociais: ver a Collection de um amigo, compartilhar a Lista de desejos, ver quais amigos têm uma Publication. Ficam num item próprio do ROADMAP.
- Outras formas de entrar (link mágico por e-mail, senha).
- Cadastro aberto, sem convite.
- Avisar por e-mail o convite ou a aprovação de um pedido: quem convida avisa a pessoa.
- Bloquear de vez uma pessoa que pede acesso.
- Apagar a própria conta e perfil editável (nome e foto vêm do Google).
- Permissões além dos dois papéis (User e Admin).
- Mostrar a sinopse da Panini.

## Questões em aberto

- Nenhuma de produto. O provedor de login, a forma da sessão, onde guardar o papel e o Invite, e a troca do User provisório pelo da sessão ([#66](https://github.com/edutdutra/society-comics/issues/66)) ficam para a spec.
