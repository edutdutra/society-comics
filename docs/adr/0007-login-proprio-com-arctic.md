# Login próprio com openid-client e sessões no nosso banco

O login com Google é implementado por nós: o `openid-client` faz só o fluxo OAuth (state, PKCE, troca do código e validação do ID token), e as sessões, os Users, os Invites e os Access Requests ficam nas nossas coleções, com os nossos repositórios, schemas Zod e soft delete. Não usamos uma biblioteca de autenticação como Better Auth ou Auth.js. Com só o Google, o que elas resolveriam é pequeno, e o resto (convites, pedidos de acesso, papéis, a trava do último Admin) é regra nossa de qualquer jeito. Essas bibliotecas criam as próprias coleções, com o próprio formato, fora do padrão do projeto (plural em snake_case, `BaseDocument`, soft delete), e a nossa regra teria que se encaixar nos hooks delas. A sessão fica no banco, não num cookie criptografado, porque "remover o acesso tira na hora" exigiria consultar o User a cada requisição de qualquer forma.

## Consequences

- Os cuidados de segurança são nossos: cookie `httpOnly`, `sameSite=lax` e `secure` fora do ambiente local; token aleatório guardado no banco só como hash; state e PKCE no fluxo OAuth; destino do retorno restrito a caminhos internos; conferência da origem nas escritas da API.
- Outra forma de entrar (link mágico, outro provedor) é código nosso: um cliente novo ao lado do Google, que entrega a mesma identidade ao `UserService`.
- Trocar por uma biblioteca depois exigiria migrar `users` e `sessions` para o formato dela.

## Atualização (issue #73)

A decisão original usava o `arctic`. Na implementação, o pacote estava marcado no npm como "não é mais suportado" em todas as versões, e foi trocado pelo `openid-client`: uma biblioteca OpenID certificada e mantida, que além do fluxo valida o ID token. O resto da decisão não muda, e o cliente do Google continua atrás de uma interface pequena na API (`GoogleAuth`), que os testes trocam por um falso. O nome do arquivo ficou o mesmo para não quebrar os links.
