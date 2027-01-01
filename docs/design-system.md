# Design system

A identidade visual do Society Comics. Toda tela nova segue este documento; um componente ou cor que não está aqui entra primeiro aqui.

## Direção

**Estante, com azul de marca.** Moderno e neutro: neutros quentes (a escala _stone_ do Tailwind), cartões claros com cantos arredondados e as capas como destaque. Duas cores fazem a marca, sempre em pequenas doses:

- **Azul** é a marca: logotipo, faixa do topo, estado ativo (filtro, página atual), links, foco e o total de resultados.
- **Laranja** é o destaque: só o selo "Pré-venda".

O amarelo do "Pendente" é sinal de atenção, não de marca. Fora isso, a tela é neutra: quem dá cor são as capas.

Escolhida entre três direções (Galeria, Estante e Arquivo) e duas cores de marca (roxo e azul), em 2026-12-18.

## Temas

Claro e escuro, pela preferência do sistema (`prefers-color-scheme`), sem botão de troca. Todo token tem valor nos dois temas.

## Cores

| Token | Uso | Claro | Escuro |
|---|---|---|---|
| `background` | fundo da página | `#F5F5F4` | `#1C1917` |
| `foreground` | texto principal | `#1C1917` | `#FAFAF9` |
| `card` / `popover` | cartões, campos, menus | `#FFFFFF` | `#292524` |
| `muted` | superfícies secundárias, esqueleto | `#E7E5E4` | `#44403C` |
| `muted-foreground` | metadados, rótulos, "não informado" | `#57534E` | `#A8A29E` |
| `border` / `input` | bordas de cartões e campos | `#E7E5E4` | `#44403C` |
| `primary` | azul de marca | `#1D4ED8` | `#60A5FA` |
| `primary-foreground` | texto sobre o azul | `#FFFFFF` | `#1C1917` |
| `brand-soft` | fundo da capa padrão e de realces leves | `#DBEAFE` | `#172554` |
| `brand-soft-foreground` | texto sobre `brand-soft` | `#1D4ED8` | `#60A5FA` |
| `presale` | selo "Pré-venda" | `#C2410C` | `#FB923C` |
| `presale-foreground` | texto do selo "Pré-venda" | `#FFFFFF` | `#1C1917` |
| `pending` | selo e aviso "Pendente" | `#FEF9C3` | `#422006` |
| `pending-foreground` | texto do "Pendente" | `#854D0E` | `#FDE047` |
| `destructive` | erros | `#B91C1C` | `#F87171` |
| `overlay` | fundo da tela atrás de um diálogo | `rgb(28 25 23 / 0.8)` | `rgb(12 10 9 / 0.85)` |
| `ring` | contorno de foco | = `primary` | = `primary` |

`secondary` e `accent` (nomes do shadcn/ui) usam os valores de `muted`: são o fundo de botões secundários e de itens em hover. O "destaque" do app é o `presale`, não o `accent` do shadcn.

**Contraste** (WCAG): todo par de texto passa de 5:1. Os menores são `primary` sobre `card` no escuro (5,97), `presale-foreground` sobre `presale` no claro (5,18) e `destructive` sobre `card` no escuro (5,48). Uma cor nova só entra com contraste de 4,5:1 ou mais nos dois temas.

## Tipografia

| Papel | Fonte | Tamanho / peso |
|---|---|---|
| Logotipo | Space Grotesk | 22px / 700, `tracking-tight` |
| Título da página (`h1`) | Space Grotesk | 28px / 700 (24px no celular) |
| Título de seção (`h2`) | Space Grotesk | 18px / 600 |
| Corpo | Inter | 16px / 400 (14px em listas e filtros) |
| Título no cartão | Inter | 14px / 600, sempre 2 linhas de altura |
| Metadados | Inter | 12px / 400, `muted-foreground` |
| Selo | Inter | 11px / 600 |
| Rótulo pequeno | Inter | 12px / 600, maiúsculas, espaçamento 0,08em |

As duas fontes vêm do Google Fonts por `next/font`, com o subconjunto `latin` (acentos do português incluídos).

## Espaçamento e forma

- **Base de 4px**, a escala padrão do Tailwind. Os valores mais usados: 8 (dentro de componentes), 16 e 24 (entre blocos), 32 (margem da página no computador).
- **Margem da página:** 16px no celular, 24px no tablet, 32px no computador. Conteúdo com largura máxima de 1280px, centralizado.
- **Raio:** 12px em campos, botões e chips (`--radius`, `rounded-lg`); 16px em cartões (`rounded-xl`); 8px nas capas e nos selos (`rounded-sm`); 10px no selo "SC" do logotipo.
- **Sombra:** só nos cartões do tema claro, `0 1px 2px rgb(28 25 23 / 0.08)`. No escuro, sem sombra.
- **Toque:** todo alvo de toque tem pelo menos 44×44px.
- **Cursor:** todo botão habilitado mostra o cursor de mão (regra base no `globals.css`).

## Ícones

lucide-react, traço 2px, 16–20px ao lado de texto. Ícone sozinho num botão leva `aria-label`; ícone decorativo leva `aria-hidden`.

## Componentes

Só os que as páginas de Publicações, de Minha coleção, da Lista de desejos, da Publicação, de Entrar e de Pessoas usam. "Minha coleção" e "Lista de desejos" têm a mesma estrutura de "Publicações" (filtros, total, grade, paginação e esqueleto).

### Cabeçalho

- Faixa de 4px em `primary` no topo da página.
- À esquerda, o logotipo: o selo "SC" (34×34px, `primary`, texto `primary-foreground` em Space Grotesk 14px/700) e "Society Comics".
- Ao lado do logotipo, os links das listas, "Publicações" e, só para o User, "Minha coleção" e "Lista de desejos": 44px de altura, raio 12px, texto 14px/500 em `muted-foreground` (`foreground` no hover). A página atual fica com fundo `brand-soft` e texto `brand-soft-foreground`, com `aria-current="page"`.
- À direita, ocupando o resto da linha, a busca. No celular, os links e a busca descem, cada um para uma linha própria. Os links ficam numa linha só, sem quebrar o texto, com 8px de padding lateral; numa tela estreita demais, a linha rola de lado.
- No fim da linha, o menu do User (ver Menu do User) ou, para o Visitor, o botão `primary` "Entrar" (ícone `LogIn`), um link para `/entrar` com a página atual em `voltar`. No celular, os dois ficam na linha do logotipo, à direita.

### Busca

- Campo de 44px de altura, fundo `card`, borda `input`, raio 12px, ícone de lupa à esquerda em `muted-foreground`.
- Placeholder: "Título, autor ou edição original". Tem `<label>` (pode ser só para leitores de tela).
- Numa lista ("Publicações", "Minha coleção" ou "Lista de desejos"), busca nela mesma; nas outras páginas, em "Publicações".
- Foco: contorno de 2px em `ring`.

### Filtros e ordem

- Uma linha de chips que quebra quando falta espaço: 36px de altura, raio 12px, fundo `card`, borda `border`, texto 13px/500.
- Chip de seleção (Coleção da editora, Minha coleção) leva um chevron; chip de alternância (A caminho, Pré-venda, Pendentes) não.
- **Modo compra:** só para o User, fecha a linha dos filtros, à direita, nas três listas ("Publicações", "Minha coleção" e "Lista de desejos"). Não é um filtro e não vai ao endereço. É um chip com a mesma altura dos outros: o ícone `ShoppingCart` de 16px, "Modo compra" e a chave (`Switch`, 32×18px, `input` desligada e `primary` ligada). Ligado, o chip fica com fundo `brand-soft`, texto `brand-soft-foreground` e borda na cor do texto a 30%. Liga e desliga na hora, e a faixa do Modo compra aparece ou some. No celular, quando não cabe, desce para uma linha própria, ainda à direita.
- **A caminho:** chip de alternância só na página "Minha coleção", depois de Coleção da editora e antes de Pré-venda. Mostra só os itens comprados que ainda não chegaram, e o endereço leva `a-caminho=sim`.
- **Próxima compra:** chip de alternância só na "Lista de desejos", depois de Coleção da editora e antes de Pré-venda. Mostra um cartão por Publisher Collection da lista, acompanhada ou não: o desejo de menor número, o próximo a comprar. Os desejos sem coleção ou sem número não aparecem. A busca e os outros filtros escolhem quais coleções aparecem. O endereço leva `proxima-compra=sim`. Sem nenhuma, vale o aviso de busca sem resultado.
- **Acompanhadas:** na "Lista de desejos", quando alguma coleção é acompanhada, a lista de Coleção da editora se divide em dois grupos, "Acompanhadas" primeiro e "Outras coleções" depois, cada um em ordem alfabética.
- **Minha coleção** ("Tenho / Não tenho"): só em "Publicações" e só para o User, depois de Coleção da editora, com as opções "Tenho ou não" (sem filtro), "Tenho" e "Não tenho". Tem 240px.
- O chip de seleção não muda de tamanho ao escolher: Coleção da editora tem 320px, e o valor que não cabe ganha reticências ("Coleção da editora: Absolute Caçador…"). O seletor da ordem tem a largura da opção mais longa.
- **Ativo:** fundo `primary`, texto `primary-foreground`, e o valor escolhido no rótulo ("Coleção da editora: Absolute Batman").
- A ordem fica num seletor à direita do total ("Mais recentes", "Título", "Número"). Em "Minha coleção", vem primeiro "Adicionadas por último", o padrão. Na "Lista de desejos", o padrão é "Mais recentes", seguido de "Adicionadas por último".
- No celular, os chips continuam na linha que quebra; os alvos de toque crescem para 44px.

### Total

"**128** publicações", 14px em `muted-foreground`, com o número em `primary`, peso 600. Em "Minha coleção" e na "Lista de desejos", conta itens: "**12** itens".

### Grade de capas

- Colunas: 2 no celular em pé, 3 no celular deitado, 4 no tablet, 6 no computador (a página tem 24 itens, que dividem em todas).
- Espaço entre itens: 16px na horizontal e 24px na vertical.

### Cartão da publicação

- O cartão inteiro leva à página da Publicação, com fundo `card`, padding de 10px, raio 16px e a sombra do tema claro. O link é o título, esticado sobre o cartão, para os botões sobre a capa ficarem fora dele.
- Por dentro: a capa e, abaixo dela, o título (14px/600), sempre com a altura de 2 linhas, cortado com reticências se passar delas: os cartões de uma fileira ficam do mesmo tamanho.
- Os selos ficam sobre a capa: Pré-venda, Pendente e "3 capas" no canto superior esquerdo; o número na Publisher Collection ("nº 12") no direito, só quando a Publication tem número (uma edição única não tem). O nome da coleção não aparece: o título já é ele.
- **Quero e Tenho:** só para o User (o Visitor vê o cartão sem eles), dois botões redondos de 44px no canto inferior direito da capa, a 8px das bordas e 8px entre eles, sempre visíveis (no celular não há hover). "Tenho" (ícone `BookCheck` de 20px) fica no canto; "Quero" (ícone `BookHeart`), à esquerda dele. Desligado, fundo `card` a 90% com borda `border`; ligado (a Publication na Collection, ou na Wishlist), preenchido em `primary` com o ícone em `primary-foreground`. São botões de alternância (`aria-pressed`) e mudam na hora do toque. Com o ponteiro em cima, a dica diz o que o toque faz: "Adicionar à coleção" ou "Tirar da coleção", "Adicionar à lista de desejos" ou "Tirar da lista de desejos"; se a escrita falha, voltam e o toast mostra o erro (querer uma Publication que já se tem: "Você já tem esta capa."). Tirar da coleção mostra o toast "Removida da sua coleção", e tirar da lista de desejos, "Removida da lista de desejos", os dois com "Desfazer". Em "Minha coleção", cada cartão é uma capa, com a imagem dela, e o "Tenho" tira só aquela capa: o cartão some quando a página se atualiza, e o "Desfazer" o traz de volta ao mesmo lugar. Na "Lista de desejos", cada cartão é um desejo, com a capa dele (um desejo por "qualquer capa" mostra a principal): o "Quero" tira só aquele desejo, e o "Desfazer" o traz de volta; o "Tenho" começa desligado e registra a compra: a capa desejada vai para "Minha coleção", o desejo sai e o toast "Movida para sua coleção" traz o "Desfazer", que devolve o desejo. O mesmo toast aparece ao marcar "Tenho" em qualquer cartão de uma Publication desejada. Na capa padrão do cartão, o título e "Capa indisponível" sobem para não ficar sob os botões. **A caminho (On Order):** quando todas as capas que a pessoa tem da Publication estão a caminho (no cartão de "Minha coleção", quando aquela capa está), o "Tenho" ligado troca o `BookCheck` pelo `Truck`, com as mesmas cores e dicas. Marcar uma pré-venda já a põe a caminho, e o caminhão aparece no toque. **No Modo compra,** o "Tenho" desligado já mostra o `Truck`, com a dica "Comprei, está a caminho", e o toque põe a capa a caminho; ligado, continua tirando da coleção. O "Tenho" da Lista de desejos registra a compra a caminho, e o toast diz "Movida para sua coleção, a caminho". Em "Minha coleção", o cartão da capa a caminho leva o selo "A caminho" no topo dos selos, e o lugar do "Quero" (que numa capa que se tem só daria erro) fica com o **"Chegou"**: redondo como os outros, ícone `PackageCheck`, dica "Marcar que chegou". Não é de alternância (sem `aria-pressed`) e muda na hora do toque. O toast "Marcada como chegou" traz o "Desfazer", que devolve a capa a "A caminho"; o cartão fica no mesmo lugar. Se a capa saiu da coleção em outro aparelho, ou já tinha chegado, não há toast: a página só se atualiza.
- Quando a Publication casou por uma Issue na busca, uma linha a mais: "Contém Batman (2016) #45", 12px/500 em `primary`.
- Hover e foco: a sombra cresce um pouco e o título fica `primary`.

### Capa

- Proporção 2:3, raio 8px, `object-fit: cover`, carregamento preguiçoso, direto do CDN da Panini (`next/image` com `unoptimized`).
- Os selos ficam no canto superior esquerdo, a 8px das bordas, empilhados com 4px entre eles.

### Capa padrão

Sem capa, ou se ela falha ao carregar, a mesma caixa 2:3 recebe:

- fundo `brand-soft`;
- o título da Publication embaixo, em Space Grotesk 17px/700, cor `brand-soft-foreground`, com 14px de padding;
- abaixo do título, "Capa indisponível", 11px/500, maiúsculas, mesma cor.

Assim a grade não se desarruma, a lacuna continua informativa e fica com a cor da marca. É desenhada em CSS, sem arquivo de imagem.

### Selos

Raio 8px, padding 3px × 8px, texto 11px/600.

| Selo | Fundo | Texto |
|---|---|---|
| A caminho (só em "Minha coleção", com o ícone `Truck` de 12px antes do texto) | `card` | `primary` |
| Pré-venda | `presale` | `presale-foreground` |
| Pendente | `pending` | `pending-foreground` |
| "3 capas" (só com mais de uma) | `primary` | `primary-foreground` |
| "nº 12" (no canto oposto aos outros) | `card` | `card-foreground` |
| Administrador (em "Pessoas") | `primary` | `primary-foreground` |
| Convidado (em "Pessoas") | `muted` | `muted-foreground` |

### Paginação

- Botões de 44×44px, raio 12px, borda `border`, texto 14px/500.
- Anterior e próxima com chevron e `aria-label`; reticências entre números distantes.
- **Página atual:** fundo `primary`, texto `primary-foreground` e `aria-current="page"`.
- Fica centralizada abaixo da grade, dentro de um `<nav aria-label="Páginas">`.

### Página da Publicação

- No computador, duas colunas: a capa principal (até 360px de largura) e os dados ao lado. No celular e no tablet em pé, uma coluna, com a capa no topo.
- **Completar pela loja:** só para o Admin, quando a fonte deixou de entregar algum dado, ou uma capa variante, um botão secundário com o ícone de recarregar no canto superior direito, ao lado do título (no celular, acima dele, à direita). Enquanto roda, o ícone gira e o texto vira "Completando…"; o resultado vem num toast (sucesso com o que foi completado, atenção quando a loja também não tem, ou o erro), e os dados da página se atualizam. Se o Backfill completa tudo, o botão some.
- **Dados:** uma lista de rótulo e valor. Rótulo em 12px/600 `muted-foreground`, valor em 16px. Um dado ausente aparece como "não informado", em `muted-foreground`.
- **Edições originais:** uma lista em texto, na ordem da Publication.
- **Quero e Tenho:** só para o User, ao lado do título, antes do "Completar pela loja" (no celular, acima do título, à direita), dois botões de 44px com ícone e texto: "Quero" (`BookHeart`), que vale para qualquer capa, e "Tenho" (`BookCheck`), que vale para a capa principal. Desligados, fundo `card` com borda `border`; ligados ("qualquer capa" na Wishlist, ou a capa principal na Collection), preenchidos em `primary` com texto `primary-foreground`. São botões de alternância (`aria-pressed`), com as mesmas dicas e os mesmos toasts dos botões do cartão. Com a capa a caminho, o "Tenho" mostra o `Truck` no lugar do `BookCheck`, como no cartão (vale também para as variantes). No Modo compra, o "Tenho" desligado do título vira "A caminho", com o `Truck`, como nos cartões. Com a capa principal, o "Quero" dá lugar à troca de estado, com ícone e texto como os outros: "Chegou" (`PackageCheck`) quando ela está a caminho, e "A caminho" (`Truck`, dica "Marcar como comprada, a caminho") quando já chegou, para corrigir uma marcação errada. Os toasts são "Marcada como chegou" e "Marcada como a caminho", os dois com "Desfazer". Querer uma capa variante não liga o "Quero" do título, e querer "qualquer capa" substitui os desejos por variantes.
- **Capas variantes:** uma seção depois das edições originais, só quando há variantes. Miniaturas de 96px de largura (2:3, raio 6px) numa linha que quebra; tocar numa a abre ampliada no diálogo de capa. Para o User, embaixo de cada miniatura, 8px abaixo, os botões redondos "Quero" e "Tenho" do cartão, lado a lado (dois de 44px com 8px entre eles ocupam os 96px da miniatura), que valem para aquela capa (nomes acessíveis "Quero a capa variante 2" e "Tenho a capa variante 2"). Querer uma variante desliga o "Quero" do título; ter uma capa impede de querê-la ("Você já tem esta capa."), e por isso, numa variante que se tem, o lugar do "Quero" fica com a troca redonda entre "Chegou" e "A caminho" (nomes acessíveis "Chegou a capa variante 2" e "Capa variante 2 a caminho"). Ter a principal e uma ou mais variantes ao mesmo tempo é normal: cada capa é um item da Collection.
- **Mais da coleção:** abaixo de tudo, na largura da página, "Mais de {coleção}" com até quatro cartões da mesma Publisher Collection (a primeira, a anterior, a seguinte e a última), na grade de capas, e o link "Ver toda a coleção" à direita do título. Para o User, ao lado do link, o botão de acompanhar a coleção (ver "Acompanhar coleção"). Sem nenhuma outra, a seção não aparece.

### Acompanhar coleção

- Só para o User, em dois lugares: na seção "Mais de {coleção}" da página da Publicação, ao lado de "Ver toda a coleção", e no topo de "Publicações" quando o filtro Coleção da editora está escolhido, numa linha acima dos filtros com o nome da coleção (18px/600) à esquerda e o botão à direita.
- **Acompanhar coleção:** botão secundário de 44px, com o ícone `BellPlus` e um chevron. Abre um menu como o do User (ver Menu do User), alinhado à direita do botão, com 288px de largura e um item de duas linhas por escolha: o nome (14px/500) e, embaixo, uma explicação em 12px `muted-foreground`. "Todas que faltam" ("Os números que você ainda não tem entram na Lista de desejos") e "Só as próximas" ("Só os números depois do maior que você tem"). Numa coleção sem números, só a primeira.
- **Deixar de acompanhar:** o mesmo botão, com o ícone `BellOff` e sem menu: deixa de acompanhar na hora, sem confirmação. Os desejos ficam.
- **Sugestão:** ao marcar "Tenho", "A caminho" ou "Chegou" num número de uma coleção que a pessoa não acompanha e da qual já tem duas ou mais Publications, um toast de informação pergunta "Acompanhar {coleção}?", com o botão "Acompanhar" no lugar do "Desfazer". Vem depois do toast da marcação, quando há um. O toque abre um diálogo (`popover`, até 384px, raio 16px) com o título "Acompanhar {coleção}", a frase "Quais números entram na sua Lista de desejos?" e as duas escolhas do menu, uma por linha: caixas de fundo `card`, borda `border`, raio 12px, com o nome e a explicação; no hover, `brand-soft`. Escolher acompanha e fecha; ignorar é deixar o toast sumir.
- O botão troca na hora do toque e volta se a escrita falhar. O toast de acompanhar diz quantos números entraram ("Acompanhando Crônicas de Vidro: 2 números entraram na Lista de desejos"), e o de deixar lembra que os desejos continuam.

### Diálogo de capa

- A capa sozinha, o maior possível: até 90% da largura e 85% da altura da tela, num cartão `popover` com raio 16px e padding de 8px.
- Fundo da tela em `overlay`; fecha pelo botão secundário de 44px com o ícone X no canto superior direito, pelo Esc ou tocando fora.

### Avisos

- **Pendente** (na página da Publicação): uma caixa com fundo `pending`, texto `pending-foreground`, raio 12px, ícone de alerta, um título curto e a lista dos trechos não interpretados.
- **Vazio** (Catalog vazio, Minha coleção ou Lista de desejos vazia, busca sem resultado, página além do fim): um bloco centralizado com ícone de 40px em `muted-foreground`, um título (18px/600), uma frase de explicação e, quando houver ação, um botão `primary` ("Limpar busca e filtros", "Ir para a primeira página", "Ver publicações").
- **Erro:** o mesmo bloco, com o ícone em `destructive` e o botão "Tentar de novo".

### Entrar

- A página `/entrar`, centralizada como a de não encontrada: o título "Entrar" (24px/700), a frase "Entre com a sua conta Google para marcar o que você tem e o que quer." em `muted-foreground` e o botão `primary` "Entrar com Google", um link que leva ao Google (com o destino em `voltar`).
- **Pedido pendente:** acima da frase, uma caixa `card` com borda `border`, raio 12px, padding 16px e texto 14px: "Seu acesso ainda não foi liberado." (600), "Quem administra o app já pode ver seu pedido." e "Você tentou entrar com **e-mail**." em `muted-foreground`. É um `<output>`, anunciado pelos leitores de tela.
- **Falha:** a mesma caixa, com a borda em `destructive` a 40% e `role="alert"`: "Não deu para entrar." e "A entrada com Google não terminou. Você continua navegando sem entrar."; o botão vira "Tentar de novo".

### Avatar

- A foto da conta Google, redonda, com 32px. Sem foto, a inicial do nome em 14px/600, `brand-soft-foreground` sobre `brand-soft`; sem nome, o ícone `UserRound` de 16px.
- É decorativo (`alt` vazio): o nome ao lado é quem diz de quem é.
- Componente: `Avatar` (Base UI, em `src/components/ui/avatar.tsx`).

### Menu do User

- **Botão:** o avatar e o nome em 14px/500, com 44px de altura e raio 12px. No hover e com o menu aberto, fica com o fundo `brand-soft` e o texto `brand-soft-foreground`, como o link da página atual. No celular, só o avatar, e o nome fica para os leitores de tela.
- **Menu:** abre com o ponteiro em cima do botão (e fecha 150ms depois que ele sai) ou com um toque. Fica 6px embaixo do botão, com a mesma largura dele (no mínimo 144px), num cartão `popover` com borda `border`, raio 12px, `shadow-card` e padding de 4px. Cada item tem 36px de altura (44px nas telas de toque), raio 8px, texto 14px e um ícone de 16px à esquerda; o item em foco ou sob o ponteiro fica `brand-soft`, com texto `brand-soft-foreground`. Fecha pelo Esc ou tocando fora.
- Itens: "Pessoas" (ícone `UsersRound`, só para o Admin, leva a `/pessoas`) e "Sair" (ícone `LogOut`).
- Componente: `DropdownMenu` (Base UI, em `src/components/ui/dropdown-menu.tsx`).

### Faixa do Modo compra

- Logo abaixo do cabeçalho, em todas as páginas, só enquanto o Modo compra está ligado (e só para o User). O modo liga pela chave na linha dos filtros (ver "Filtros e ordem"). Ocupa a largura toda, com fundo `brand-soft`, texto `brand-soft-foreground` e bordas de 1px em cima e embaixo, na mesma cor do texto a 20%. O conteúdo segue a largura máxima e as margens do cabeçalho.
- Por dentro: o ícone `ShoppingCart` de 16px, o texto "Modo compra ligado: o que você marcar entra como A caminho" (14px/500) e, à direita, o botão secundário "Desligar" com fundo `card`, que desliga o modo e tira a faixa.
- É uma região com o nome "Modo compra". Vem do server já no estado certo, sem piscar ao carregar.

### Pessoas

- A página `/pessoas`, só do Admin, com o título "Pessoas" e até três seções (título de seção, 18px/600).
- **Pedidos de acesso:** a primeira seção, só quando há pedidos. Um cartão como o de "Quem tem acesso", uma linha por pedido, do mais recente para o mais antigo: o avatar de 40px, o nome (14px/600), o e-mail e "Tentou entrar em {data}", os dois em 12px `muted-foreground`. À direita, "Aprovar" (`primary`, ícone `UserCheck`) e "Dispensar" (secundário, ícone `X`); no celular, os dois descem para uma linha própria, dividindo a largura do cartão. Aprovar passa a pessoa para "Quem tem acesso", com o toast "{pessoa} agora tem acesso ao app."; dispensar tira o pedido, com o toast "Pedido de {pessoa} dispensado.". Nenhum dos dois pede confirmação.
- **Convidar:** o rótulo "E-mail" (14px/500), o campo e o botão `primary` "Convidar" (ícone `UserPlus`) lado a lado, até 576px de largura; no celular, o botão desce, na largura do campo. Abaixo, em 12px `muted-foreground`, a dica "Tem que ser o e-mail da conta Google da pessoa.". Enquanto envia, o botão diz "Convidando…"; depois, o campo se esvazia e o toast confirma.
- **Quem tem acesso:** um cartão `card` com raio 16px e `shadow-card`, uma linha por pessoa, separadas por borda `border`, com padding de 16px. Cada linha: o avatar de 40px; o nome (14px/600), ou o e-mail de quem ainda não entrou, com "(você)" em `muted-foreground` na própria linha e os selos "Convidado" e "Administrador"; o e-mail embaixo, em 12px `muted-foreground`, quando há nome. Nomes e e-mails longos são cortados com reticências.
- **Remover acesso:** o botão `destructive` (fundo `destructive` a 10%, texto `destructive`, ícone `UserMinus`) à direita de cada linha, menos na própria; no celular, numa linha só dele, na largura do cartão. Remove sem pedir confirmação, e o toast diz "{pessoa} não tem mais acesso ao app.".

### Toast

- O retorno de uma ação que não muda de tela (ex.: "Completar pela loja"). Fica no canto superior direito; no celular, em cima, na largura da tela. Some sozinho depois de alguns segundos, e o tempo para com o ponteiro em cima.
- Um cartão `popover` com borda `border`, raio 16px e `shadow-card`, texto em 14px. Só o ícone de 16px muda com o tipo: sucesso (`CircleCheck`, em `primary`), atenção (`TriangleAlert`, em `pending-foreground`), erro (`OctagonX`, em `destructive`) e informação (`Info`, em `muted-foreground`).
- **Desfazer:** quando a ação pode ser desfeita (tirar da coleção ou da lista de desejos, ou o "comprei"), o toast traz à direita um botão `primary` de 36px, raio 12px, texto 14px/500: "Desfazer". Tirar não pede confirmação; o toast é a saída.
- Componente: `Toaster` (Sonner, em `src/components/ui/sonner.tsx`), uma vez no layout; dispara com `toast.success`, `toast.warning`, `toast.error` ou `toast.info`.

### Dica

- Um texto curto que aparece com o ponteiro sobre um botão só de ícone, dizendo o que ele faz (ex.: os botões do cartão). Abre depois de 300ms, acima do botão, com uma seta; no toque não aparece, e o botão continua com o nome acessível próprio.
- Fundo `foreground`, texto `background` em 12px, raio 10px, padding 6px × 12px.
- Componente: `Tooltip` (Base UI, em `src/components/ui/tooltip.tsx`).

### Esqueleto

Enquanto os resultados carregam, a grade mostra cartões com a capa e duas linhas em `muted`, sem animação de brilho.

## Tokens

Os valores ficam em [`src/app/globals.css`](../src/app/globals.css): as variáveis de cada tema em `:root` (o escuro dentro de `@media (prefers-color-scheme: dark)`) e o mapeamento para o Tailwind em `@theme inline`. Os nomes seguem o shadcn/ui, mais os do domínio (`brand-soft`, `presale`, `pending`).

As classes saem desses nomes:

| Para | Classe |
|---|---|
| selo de pré-venda | `bg-presale text-presale-foreground` |
| selo e aviso de pendente | `bg-pending text-pending-foreground` |
| capa padrão | `bg-brand-soft text-brand-soft-foreground` |
| títulos | `font-heading` (já aplicada em `h1` a `h3`) |
| capas e selos (8px) | `rounded-sm` |
| campos e botões (12px) | `rounded-lg` |
| cartões (16px) | `rounded-xl` |
| sombra do cartão | `shadow-card` |
