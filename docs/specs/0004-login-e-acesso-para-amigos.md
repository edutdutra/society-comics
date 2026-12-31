# Spec 0004: Login e acesso para amigos

**PRD:** [0004](../prd/0004-login-e-acesso-para-amigos.md)

## Seams de teste

São três seams. A troca de código com o Google não tem teste: é uma integração externa, numa camada fina que a API recebe injetada.

1. **Services de acesso (`UserService` e `SessionService`)**, montados por `createServices(db)` sobre o Mongo em memória. Esse é o seam principal. Cobrem entrar (quem vira User e quem gera Access Request), convidar, aprovar, dispensar, remover o acesso e devolvê-lo, o papel de Admin com as travas, o comando do primeiro Admin herdando os dados do dono provisório, e a sessão: criar, resolver, renovar, expirar e encerrar (PRD, histórias 7–8, 12–16, 20–33 e 35).
2. **Rotas Hono via `api.request()`**, com os services reais sobre o Mongo em memória. É o primeiro teste de rota do projeto, e cobre só a **permissão**: quem pode chamar cada rota (história 34). A sessão entra pelo cookie, criada pelo próprio `SessionService` no teste.
3. **Playwright**, que confere o que cada nível de acesso vê: o Visitor sem botões e levado a entrar, o User com as listas dele e o Admin na página "Pessoas". O servidor de apoio cria o User e a sessão, sem passar pelo Google. Não repete cada regra dos seams 1 e 2.

## Modelo de dados

### `users` (muda)

Um documento por e-mail. Guarda os Users e também os Access Requests, distinguidos pelo `status`.

| Campo | Tipo | Nota |
|---|---|---|
| `email` | string | em minúsculas. **Índice único, contando os apagados** |
| `status` | `"requested"` \| `"invited"` \| `"active"` | ver a tabela abaixo |
| `role` | `"admin"` \| `"member"` | `member` ao criar. Só tem efeito em `invited` e `active` |
| `googleId` | string \| null | o `sub` da conta Google. Nulo até a primeira entrada. **Índice único parcial**, só onde não é nulo |
| `name` | string \| null | da conta Google, atualizado a cada entrada |
| `avatarUrl` | string (URL) \| null | a foto da conta Google, atualizada a cada entrada |
| `lastAttemptAt` | Date \| null | a última tentativa de entrar sem acesso. É a data mostrada em "Pedidos de acesso" |

Saem o `isOwner` e o índice único parcial dele. O documento do dono provisório continua no banco até o comando do primeiro Admin adotá-lo (ver "Comando do primeiro Admin").

| Situação | `status` | Apagado? |
|---|---|---|
| Access Request: entrou com Google sem Invite | `requested` | não |
| Invite de quem ainda não entrou | `invited` | não |
| User ativo | `active` | não |
| Pedido dispensado ou acesso removido | o último | sim (soft delete) |

**Transições:**

- **Entrar sem acesso** cria o documento como `requested`, ou atualiza o pedido que já existe. Um documento apagado é restaurado como `requested`, com o `role` e os dados pessoais de antes. É o caso de quem teve o acesso removido e tenta entrar de novo.
- **Conceder** (convidar, aprovar ou o comando do primeiro Admin) restaura o documento, se estava apagado, e o deixa `active` se ele já tem `googleId`, ou `invited` se não tem.
- **A primeira entrada** de quem é `invited` o torna `active` e grava o `googleId`.
- **Dispensar** faz o soft delete de um `requested`. **Remover o acesso** faz o soft delete de um `invited` ou `active` e encerra as sessões dele.

Nenhum desses caminhos cria um segundo documento para um e-mail: toda escrita procura antes, inclusive entre os apagados, e restaura em vez de criar. Isso evita o erro de chave duplicada com apagados (#45). Uma criação ao mesmo tempo que outra, que bate no índice único, lê de novo e segue com o documento que ganhou.

### `sessions` (nova)

| Campo | Tipo | Nota |
|---|---|---|
| `userId` | ObjectId | o User da sessão |
| `tokenHash` | string | SHA-256 do token, em hex. **Índice único** |
| `expiresAt` | Date | **Índice TTL**: o Mongo apaga de vez a sessão vencida |
| `renewedAt` | Date | a última renovação |

O token é aleatório, com 32 bytes, e vai só no cookie. O banco guarda só o hash: quem lê o banco não consegue se passar por ninguém.

**Validade:** 30 dias a partir da última renovação. Resolver uma sessão renovada há mais de um dia empurra o `expiresAt` para mais 30 dias, o que limita a escrita no banco a uma por dia. Encerrar faz o soft delete. Uma sessão de User apagado ou `requested` não resolve.

### Regras de integridade

- **Nunca sem Admin.** Tirar o papel de Admin ou remover o acesso de um Admin falha se ele for o último Admin `active`. Um Admin só `invited` não conta, porque talvez nunca entre.
- **Ninguém mexe em si mesmo.** Um Admin não remove o próprio acesso nem muda o próprio papel.
- **Sessão só para quem tem acesso.** O `SessionService` só cria sessão para `active`, e resolver confere o `status` e o `deletedAt` de novo.
- **Os dados pessoais seguem o `userId`.** Remover o acesso não toca a Collection nem a Wishlist. Restaurar o User as devolve.
- Sem transações: duas mudanças de papel no mesmo instante podem passar pela trava do último Admin. É aceito, porque tornar alguém Admin é raro, e o comando do primeiro Admin resolve.

## Interfaces

### `UserService` (muda)

Os types de entrada e de saída são schemas em `schemas/user/`, no padrão dos outros services.

- `signIn(identity)` → `{ result: "granted", userId }` ou `{ result: "requested", email }`.
  - A `identity` vem do Google: `googleId`, `email`, `emailVerified`, `name` e `avatarUrl`. Com `emailVerified` falso, lança `ValidationError`, e a entrada falha.
  - Procura pelo `googleId` e depois pelo `email`, nos dois casos inclusive entre os apagados. Um documento `invited` ou `active` não apagado é concedido: vira `active` e recebe o `googleId`, o e-mail, o nome e a foto atuais. Assim, quem muda o e-mail no Google continua o mesmo User. Qualquer outro caso vira `requested`, com `lastAttemptAt` agora.
- `people()` → `{ requests, users }`, para a página "Pessoas".
  - `requests`: os `requested`, da tentativa mais recente para a mais antiga, com `id`, `email`, `name`, `avatarUrl` e `lastAttemptAt`.
  - `users`: os `invited` e `active`, em ordem de nome (os sem nome no fim, por e-mail), com `id`, `email`, `name`, `avatarUrl`, `status` e `role`.
- `invite(email)`: concede pelo e-mail. Cria o documento `invited` se não existe. É idempotente.
- `approve(id)`: concede um `requested`. Lança `access_request_not_found` se o id não é de um pedido não apagado.
- `dismiss(id)`: soft delete de um `requested`. Mesmo erro.
- `revoke(actorId, id)`: remove o acesso. Lança `user_not_found` (não é `invited` nem `active`), `user_self_change` e `last_admin`.
- `setRole(actorId, id, role)`: lança os mesmos erros de `revoke`.
- `grantAdmin(email)`: o comando do primeiro Admin (ver abaixo). Concede e torna Admin.

Saem `ownerId()` e o `owner()` do repositório.

### `SessionService` (novo)

- `create(userId)` → `{ token, expiresAt }`. Lança `user_not_found` se o User não é `active`.
- `resolve(token)` → `CurrentUser | null`, onde `CurrentUser` é `{ id, name, avatarUrl, role }`. Renova a sessão se ela foi renovada há mais de um dia. Um token desconhecido, vencido ou de quem perdeu o acesso dá `null`.
- `end(token)`: encerra uma sessão. Não falha se ela já não existe.
- Remover o acesso encerra todas as sessões do User: o `UserService` recebe o repositório de sessões.

### Comando do primeiro Admin

`pnpm users:admin <email>`, no CLI, chama `grantAdmin`:

1. Se já existe um documento com esse e-mail, inclusive apagado, concede e torna Admin.
2. Senão, se existe o documento do dono provisório (`isOwner: true`, sem e-mail), adota-o: grava o e-mail, `status: "invited"`, `role: "admin"`, e tira o `isOwner`. A Collection e a Wishlist dele passam a ser desse e-mail.
3. Senão, cria o documento `invited` como Admin.

Serve para começar e como socorro, se o app ficar sem Admin que consiga entrar. O texto de saída fica em português no próprio comando, como no importador.

### Leitura sem User

`CatalogService.searchPublications`, `filterOptions` e `collectionNeighbors` passam a aceitar `userId: ObjectId | null`. Com `null`, `owned` e `wanted` vêm `false` em cada resumo, e um escopo pessoal (`collection`, `wishlist`) lança `unauthenticated`. `getPublication` não muda: o estado de cada capa já é uma leitura à parte.

### Login com Google

Um cliente fino sobre o `openid-client` (Google, com state e PKCE), injetado na API por `ApiDeps` (o `arctic`, da decisão original, foi descontinuado: ver o ADR 0007):

- `authorizationUrl({ state, codeVerifier })`, com os escopos `openid`, `email` e `profile`.
- `identity(callback, { state, codeVerifier })` recebe os parâmetros do retorno, confere o state e o PKCE, troca o código e lê do ID token o `sub`, o `email`, o `email_verified`, o `name` e o `picture`. O `openid-client` valida o ID token. O endereço de retorno da troca vem do `APP_URL`, não do host da requisição.

Variáveis novas: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `APP_URL`, a base do endereço de retorno. Entram no `.env.example` e no `env.ts`, validadas só quando o login é usado, para que os testes e o e2e não dependam delas.

### Cookie da sessão

- `sc_session`: `httpOnly`, `sameSite=lax`, `path=/`, `maxAge` de 30 dias, e `secure` quando o `APP_URL` é `https`.
- O **`proxy`** do Next regrava o cookie com mais 30 dias a cada navegação, só reenviando o valor que já existe, sem consultar o banco. As respostas da API com uma sessão válida também o regravam. Uma sessão inválida na API apaga o cookie.

### Quem está usando

- **Na API**, um middleware lê o cookie e resolve a sessão no início de cada requisição, guardando o `CurrentUser` (ou `null`) no contexto do Hono. Cada rota declara o que exige: estar logado (`unauthenticated`, 401) ou ser Admin (`forbidden`, 403). O `getCurrentUserId` sai de `ApiDeps`, e entra o cliente do Google.
- **Nas páginas**, uma função do front lê o cookie com `cookies()` e chama `sessions.resolve`, memorizada por requisição com o `cache` do React (sem `use cache: private`, porque resolver pode renovar a sessão). Ela fica dentro de `<Suspense>`, como toda leitura de requisição com `cacheComponents`.
- Sai `getCurrentUserId()`, de `services/index.ts`.
- **Os services não conhecem papéis.** A permissão é da API e das páginas. O CLI, que é confiável, continua chamando a importação e o Backfill sem User.

### Rotas da API

| Rota | Exige | Entrada | Saída | Erros |
|---|---|---|---|---|
| `GET /api/auth/google?voltar=` | – | caminho interno | redireciona ao Google | – |
| `GET /api/auth/google/callback` | – | `code`, `state` | redireciona (ver abaixo) | – |
| `POST /api/auth/sair` | – | – | `{ ok: true }`, apaga o cookie | – |
| `POST /api/publications/:id/backfill` | Admin | – | como hoje | + `unauthenticated`, `forbidden` |
| `POST`/`DELETE` em `/api/collection` e `/api/wishlist` | logado | como hoje | como hoje | + `unauthenticated` |
| `POST /api/users` | Admin | `{ email }` | `{ id }` | `validation_failed` |
| `DELETE /api/users/:id` | Admin | – | `{ ok: true }` | `user_not_found`, `user_self_change`, `last_admin` |
| `PUT /api/users/:id/role` | Admin | `{ role }` | `{ ok: true }` | os mesmos |
| `POST /api/access-requests/:id/approve` | Admin | – | `{ ok: true }` | `access_request_not_found` |
| `DELETE /api/access-requests/:id` | Admin | – | `{ ok: true }` | `access_request_not_found` |

**Entrar:**

- `GET /api/auth/google` grava em cookies curtos (10 minutos, `httpOnly`) o state, o PKCE e o destino, e leva ao Google. O `voltar` só vale como caminho interno: começa com `/` e não com `//`. Qualquer outro valor vira `/`.
- O callback confere o state, troca o código e chama `signIn`:
  - `granted`: cria a sessão, grava o cookie e leva ao destino;
  - `requested`: leva a `/entrar?acesso=pendente&email=<email>`;
  - state errado, código recusado, Google fora do ar ou e-mail não verificado: leva a `/entrar?erro=falhou` e loga o motivo.
  - Os cookies curtos são apagados em todos os casos.

**CSRF:** o cookie `sameSite=lax` não segue em `POST` de outro site, e o middleware `csrf` do Hono confere a origem das escritas.

**Erros novos em `ErrorCode`**, com tradução em `Errors`: `unauthenticated`, `forbidden`, `user_not_found`, `access_request_not_found`, `user_self_change` e `last_admin`. Entram as classes `UnauthorizedError` (401) e `ForbiddenError` (403), e `ErrorStatus` ganha esses dois códigos.

### Páginas

- **`/entrar`** (nova): o botão "Entrar com Google", um link para `/api/auth/google` com o `voltar` recebido. Com `acesso=pendente`, mostra "Seu acesso ainda não foi liberado. Quem administra o app já pode ver seu pedido" e o e-mail. Com `erro=falhou`, mostra que não deu para entrar e o botão de tentar de novo. Um User já logado vai direto ao `voltar`, ou a `/`.
- **`/minha-colecao`** e **`/lista-de-desejos`**: o Visitor é levado a `/entrar?voltar=<caminho com a busca>`.
- **`/pessoas`** (nova): o Visitor é levado a `/entrar`, e o User comum recebe `notFound()`. O Admin vê:
  - "Pedidos de acesso": foto, nome, e-mail e data de cada pedido, com "Aprovar" e "Dispensar". A seção some quando não há pedidos;
  - "Convidar": o campo de e-mail, com a dica de que tem que ser o e-mail da conta Google;
  - a lista de pessoas: foto e nome, ou só o e-mail de quem ainda não entrou, com a marca "Convidado" e a marca "Administrador". As ações são "Tornar administrador" ou "Tirar administrador" e "Remover acesso". Nada disso aparece na própria linha.
- **Cabeçalho:**
  - o Visitor vê "Entrar", que leva a `/entrar` com a página atual em `voltar`;
  - o User vê a foto e o nome, num menu com "Pessoas" (só Admin) e "Sair";
  - os links "Minha coleção" e "Lista de desejos" só aparecem para o User;
  - a parte que depende do User fica em `<Suspense>`, sem nada no lugar enquanto carrega.
- **"Publicações" e a página da Publication:** "Tenho", "Quero" e o filtro "Tenho / Não tenho" (#58) só aparecem para o User, e "Completar pela loja" só para o Admin.

**Ações do front:** cada ação de "Pessoas" e o "Sair" é um hook com mutation do React Query, pelo `ApiClient`. O retorno aparece num toast, e o hook chama `router.refresh()`. "Sair" leva a `/`. Um `unauthenticated` em qualquer ação mostra "Sua sessão terminou. Entre de novo." e chama `router.refresh()`, que mostra a tela de Visitor (história 35).

**Componentes:** entram do shadcn o `dropdown-menu`, para o menu do User, e o `avatar`, seguindo o [design system](../design-system.md). A seção de cada um entra no documento junto com o componente.

**Textos:** namespaces novos no `pt-BR.json` para `/entrar`, `/pessoas` e o menu do User.

## Decisões técnicas

- **Login próprio com `arctic` e sessões no nosso banco** ([ADR 0007](../adr/0007-login-proprio-com-arctic.md)). Com só o Google, o que uma biblioteca de autenticação resolveria é pequeno, e o resto (convites, pedidos, papéis, travas) é regra nossa, que fica melhor nos nossos services, repositórios e schemas.
- **Invite e Access Request moram no User.** Uma coleção só, com `status`, dá um único índice único de `email` e uma única regra de "procurar entre os apagados e restaurar". "Convidar de novo devolve tudo" e "quem teve o acesso removido pede de novo" saem de graça. O preço é que nem todo documento de `users` é um User do glossário. A proteção é a sessão só existir para `active` e resolver conferir de novo.
- **Sessão no banco, não em cookie criptografado.** "Remover o acesso tira na hora" exigiria consultar o User a cada requisição de qualquer jeito. Com a sessão no banco, "Sair" e remover o acesso valem na próxima requisição. Renovar no máximo uma vez por dia limita as escritas.
- **O `proxy` só regrava o cookie.** Um Server Component não grava cookie, e o `proxy` roda em toda navegação, inclusive nas pré-carregadas. Por isso ele não lê o banco, como recomenda a documentação do Next.
- **Permissão na API e nas páginas, não nos services.** O CLI chama os services sem User, e eles continuam sem saber quem chama. As regras sobre pessoas (o último Admin, mexer em si mesmo) são de negócio e ficam no `UserService`.
- **Reconhecer pelo `sub` do Google, convidar pelo e-mail.** O Invite precisa ser por e-mail, porque é o que se sabe de um amigo. Depois da primeira entrada, o `sub` não muda quando a pessoa troca o e-mail no Google.
- **O primeiro Admin por comando, não por variável.** Uma variável de ambiente seria configuração permanente para algo que acontece uma vez, e não ajudaria se o app ficasse sem Admin. O comando serve para os dois casos, e o terminal já é confiável.
- **Página de Admin com `notFound()` para o User comum,** para ele nem saber que a página existe.

## Testes

Fixtures mínimas, escritas à mão. A identidade do Google é um objeto montado no teste.

**`UserService`** (Mongo em memória):

- `signIn`:
  - de um e-mail `invited` torna o User `active`, com o `googleId`, o nome e a foto;
  - de um `active` atualiza o nome e a foto, e o reconhece pelo `googleId` mesmo com outro e-mail, atualizando o e-mail;
  - sem documento, cria um `requested`; de novo, atualiza o mesmo pedido e o `lastAttemptAt`, sem criar outro;
  - de um pedido dispensado o restaura como `requested`;
  - de quem teve o acesso removido o restaura como `requested`, sem acesso;
  - com e-mail não verificado, falha;
  - trata o e-mail sem diferença de maiúsculas.
- `invite`:
  - de um e-mail novo cria um `invited` `member`;
  - de um já convidado não cria outro;
  - de um `requested` o torna `active`;
  - de quem teve o acesso removido o restaura, e a Collection e a Wishlist dele voltam a aparecer.
- `approve` torna um pedido `active`; `dismiss` o tira de `people()`; os dois dão `access_request_not_found` para id inexistente, apagado ou que não é pedido.
- `revoke`:
  - tira o User de `people()` e encerra as sessões dele;
  - mantém os itens da Collection;
  - dá `user_self_change` para si mesmo e `last_admin` para o último Admin `active`.
- `setRole` torna Admin e tira o papel, com as mesmas travas; um Admin só `invited` não conta para a trava.
- `people()` separa os pedidos dos Users, nas ordens da interface.
- `grantAdmin`:
  - adota o dono provisório: o e-mail passa a ter a Collection e a Wishlist dele, e o `isOwner` sai;
  - sem dono provisório, cria um Admin `invited`;
  - de um e-mail existente, inclusive apagado, o restaura como Admin.

**`SessionService`** (Mongo em memória):

- `create` e `resolve` devolvem o User; um token desconhecido dá `null`.
- O banco não guarda o token, só o hash.
- Uma sessão vencida dá `null`; uma renovada há mais de um dia ganha mais 30 dias, e uma renovada há menos não grava nada.
- `end` encerra a sessão; uma sessão de User com acesso removido dá `null`.
- `create` para um `invited` ou `requested` dá `user_not_found`.

**`CatalogService`** (Mongo em memória):

- Com `userId` nulo, a lista vem com `owned` e `wanted` falsos, e um escopo pessoal dá `unauthenticated`.

**Rotas Hono** (`api.request()`, Mongo em memória):

- Sem cookie: as escritas da Collection e da Wishlist, o Backfill e as rotas de "Pessoas" dão 401 `unauthenticated`.
- Com a sessão de um `member`: o Backfill e as rotas de "Pessoas" dão 403 `forbidden`, e a Collection funciona com o User da sessão.
- Com a sessão de um Admin: as rotas de "Pessoas" funcionam.
- Um cookie de sessão encerrada dá 401 e apaga o cookie.
- Uma escrita com `Origin` de outro site é recusada.

**Playwright:**

- O servidor de apoio ganha `POST /sessao`, com o papel: cria um User `active` e uma sessão e devolve o token. Ganha também `POST /pedido`, que cria um Access Request. O `POST /pessoal/vazio` passa a limpar também os Users e as sessões.
- O projeto `chromium` roda como Visitor. O projeto `pessoal` grava o cookie de um `member` antes de cada teste, e "Pessoas" roda num projeto próprio, em série, com um Admin.
- Cenários:
  - O Visitor vê "Publicações" e a página da Publication com capas, sem "Tenho", "Quero", o filtro "Tenho / Não tenho" e "Completar pela loja", e com "Entrar" no cabeçalho.
  - O Visitor que abre "Minha coleção" vai para `/entrar` com o `voltar`.
  - `/entrar?acesso=pendente&email=…` mostra a mensagem com o e-mail.
  - O User vê a foto e o nome no cabeçalho, sem "Pessoas" e sem "Completar pela loja"; "Sair" o leva a `/` como Visitor.
  - O User comum que abre `/pessoas` vê a página de não encontrada.
  - O Admin convida um e-mail, que aparece como "Convidado"; aprova um pedido, que vira pessoa; dispensa outro; remove o acesso de alguém; e não vê ações na própria linha.
  - Os testes pessoais que já existem continuam passando, agora logados.

## Fora de escopo

- Deploy (item 7 do ROADMAP) e o cadastro do app no Google Cloud, que fica descrito no `.env.example`.
- Outras formas de entrar, cadastro aberto e bloqueio permanente de quem pede acesso.
- Avisar por e-mail o convite ou a aprovação.
- Ver de que aparelhos se está logado, ou encerrar as sessões de outros aparelhos.
- Transações ou travas contra duas mudanças de papel ao mesmo tempo.
- Recursos sociais entre Users (item 9 do ROADMAP).
