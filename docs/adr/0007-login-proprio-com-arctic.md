# Login próprio com arctic e sessões no nosso banco

O login com Google é implementado por nós: o `arctic` faz só o fluxo OAuth (state, PKCE e troca do código), e as sessões, os Users, os Invites e os Access Requests ficam nas nossas coleções, com os nossos repositórios, schemas Zod e soft delete. Não usamos uma biblioteca de autenticação como Better Auth ou Auth.js. Com só o Google, o que elas resolveriam é pequeno, e o resto (convites, pedidos de acesso, papéis, a trava do último Admin) é regra nossa de qualquer jeito. Essas bibliotecas criam as próprias coleções, com o próprio formato, fora do padrão do projeto (plural em snake_case, `BaseDocument`, soft delete), e a nossa regra teria que se encaixar nos hooks delas. A sessão fica no banco, não num cookie criptografado, porque "remover o acesso tira na hora" exigiria consultar o User a cada requisição de qualquer forma.

## Consequences

- Os cuidados de segurança são nossos: cookie `httpOnly`, `sameSite=lax` e `secure` fora do ambiente local; token aleatório guardado no banco só como hash; state e PKCE no fluxo OAuth; destino do retorno restrito a caminhos internos; conferência da origem nas escritas da API.
- Outra forma de entrar (link mágico, outro provedor) é código nosso: um cliente novo ao lado do Google, que entrega a mesma identidade ao `UserService`.
- Trocar por uma biblioteca depois exigiria migrar `users` e `sessions` para o formato dela.
