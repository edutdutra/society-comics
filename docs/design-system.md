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
| Título no cartão | Inter | 14px / 600, até 2 linhas |
| Metadados | Inter | 12px / 400, `muted-foreground` |
| Selo | Inter | 11px / 600 |
| Rótulo pequeno | Inter | 12px / 600, maiúsculas, espaçamento 0,08em |

As duas fontes vêm do Google Fonts por `next/font`, com o subconjunto `latin` (acentos do português incluídos).

## Espaçamento e forma

- **Base de 4px**, a escala padrão do Tailwind. Os valores mais usados: 8 (dentro de componentes), 16 e 24 (entre blocos), 32 (margem da página no computador).
- **Margem da página:** 16px no celular, 24px no tablet, 32px no computador. Conteúdo com largura máxima de 1280px, centralizado.
- **Raio:** 12px em campos, botões e chips (`--radius`); 16px em cartões; 8px nas capas e nos selos; 10px no selo "SC" do logotipo.
- **Sombra:** só nos cartões do tema claro, `0 1px 2px rgb(28 25 23 / 0.08)`. No escuro, sem sombra.
- **Toque:** todo alvo de toque tem pelo menos 44×44px.

## Ícones

lucide-react, traço 2px, 16–20px ao lado de texto. Ícone sozinho num botão leva `aria-label`; ícone decorativo leva `aria-hidden`.

## Componentes

Só os que as páginas de Publicações e da Publicação usam.

### Cabeçalho

- Faixa de 4px em `primary` no topo da página.
- À esquerda, o logotipo: o selo "SC" (34×34px, `primary`, texto `primary-foreground` em Space Grotesk 14px/700) e "Society Comics".
- À direita, ocupando o resto da linha, a busca. No celular, a busca desce para uma linha própria, abaixo do logotipo.

### Busca

- Campo de 44px de altura, fundo `card`, borda `input`, raio 12px, ícone de lupa à esquerda em `muted-foreground`.
- Placeholder: "Título, autor, ISBN ou edição original". Tem `<label>` (pode ser só para leitores de tela).
- Foco: contorno de 2px em `ring`.

### Filtros e ordem

- Uma linha de chips que quebra quando falta espaço: 36px de altura, raio 12px, fundo `card`, borda `border`, texto 13px/500.
- Chip de seleção (Coleção da editora, Ano, Encadernação, Linha) leva um chevron; chip de alternância (Pré-venda, Pendentes) não.
- **Ativo:** fundo `primary`, texto `primary-foreground`, e o valor escolhido no rótulo ("Linha: DC").
- A ordem fica num seletor à direita do total ("Mais recentes", "Título", "Número na coleção").
- No celular, os chips continuam na linha que quebra; os alvos de toque crescem para 44px.

### Total

"**128** publicações", 14px em `muted-foreground`, com o número em `primary`, peso 600.

### Grade de capas

- Colunas: 2 no celular em pé, 3 no celular deitado, 4 no tablet, 6 no computador (a página tem 24 itens, que dividem em todas).
- Espaço entre itens: 16px na horizontal e 24px na vertical.

### Cartão da publicação

- Um link para a página da Publicação, com fundo `card`, padding de 10px, raio 16px e a sombra do tema claro.
- Por dentro: a capa e, abaixo dela, o título (14px/600, até 2 linhas) e uma linha de metadados (12px, `muted-foreground`): "Coleção da editora · nº 12".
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
| Pré-venda | `presale` | `presale-foreground` |
| Pendente | `pending` | `pending-foreground` |
| "3 capas" (só com mais de uma) | `primary` | `primary-foreground` |

### Paginação

- Botões de 44×44px, raio 12px, borda `border`, texto 14px/500.
- Anterior e próxima com chevron e `aria-label`; reticências entre números distantes.
- **Página atual:** fundo `primary`, texto `primary-foreground` e `aria-current="page"`.
- Fica centralizada abaixo da grade, dentro de um `<nav aria-label="Páginas">`.

### Página da Publicação

- No computador, duas colunas: a capa (até 360px de largura) e os dados ao lado. No celular e no tablet em pé, uma coluna, com a capa no topo.
- **Dados:** uma lista de rótulo e valor. Rótulo em 12px/600 `muted-foreground`, valor em 16px. Um dado ausente aparece como "não informado", em `muted-foreground`.
- **Capas variantes:** miniaturas de 64px de largura (2:3, raio 6px) numa linha que quebra. A capa mostrada no momento tem contorno de 2px em `primary`.
- **Edições originais:** uma lista de links em `primary`, na ordem da Publication.
- **Link para a loja:** botão secundário com o ícone de link externo.

### Avisos

- **Pendente** (na página da Publicação): uma caixa com fundo `pending`, texto `pending-foreground`, raio 12px, ícone de alerta, um título curto e a lista dos trechos não interpretados.
- **Vazio** (Catalog vazio, busca sem resultado, página além do fim): um bloco centralizado com ícone de 40px em `muted-foreground`, um título (18px/600), uma frase de explicação e, quando houver ação, um botão `primary` ("Limpar busca e filtros", "Ir para a primeira página").
- **Erro:** o mesmo bloco, com o ícone em `destructive` e o botão "Tentar de novo".

### Esqueleto

Enquanto os resultados carregam, a grade mostra cartões com a capa e duas linhas em `muted`, sem animação de brilho.

## Tokens

O bloco abaixo vai para o `src/app/globals.css` na fundação do front, junto com o shadcn/ui. Depois disso, o `globals.css` passa a ser a fonte dos valores, e esta seção aponta para ele.

```css
:root {
  --radius: 0.75rem;

  --background: #f5f5f4;
  --foreground: #1c1917;
  --card: #ffffff;
  --card-foreground: #1c1917;
  --popover: #ffffff;
  --popover-foreground: #1c1917;
  --primary: #1d4ed8;
  --primary-foreground: #ffffff;
  --secondary: #e7e5e4;
  --secondary-foreground: #1c1917;
  --muted: #e7e5e4;
  --muted-foreground: #57534e;
  --accent: #e7e5e4;
  --accent-foreground: #1c1917;
  --destructive: #b91c1c;
  --border: #e7e5e4;
  --input: #e7e5e4;
  --ring: #1d4ed8;

  --brand-soft: #dbeafe;
  --brand-soft-foreground: #1d4ed8;
  --presale: #c2410c;
  --presale-foreground: #ffffff;
  --pending: #fef9c3;
  --pending-foreground: #854d0e;
  --card-shadow: 0 1px 2px rgb(28 25 23 / 0.08);
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: #1c1917;
    --foreground: #fafaf9;
    --card: #292524;
    --card-foreground: #fafaf9;
    --popover: #292524;
    --popover-foreground: #fafaf9;
    --primary: #60a5fa;
    --primary-foreground: #1c1917;
    --secondary: #44403c;
    --secondary-foreground: #fafaf9;
    --muted: #44403c;
    --muted-foreground: #a8a29e;
    --accent: #44403c;
    --accent-foreground: #fafaf9;
    --destructive: #f87171;
    --border: #44403c;
    --input: #44403c;
    --ring: #60a5fa;

    --brand-soft: #172554;
    --brand-soft-foreground: #60a5fa;
    --presale: #fb923c;
    --presale-foreground: #1c1917;
    --pending: #422006;
    --pending-foreground: #fde047;
    --card-shadow: none;
  }
}

@theme inline {
  --font-sans: var(--font-inter);
  --font-heading: var(--font-space-grotesk);

  --radius-sm: calc(var(--radius) - 4px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 4px);

  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);

  --color-brand-soft: var(--brand-soft);
  --color-brand-soft-foreground: var(--brand-soft-foreground);
  --color-presale: var(--presale);
  --color-presale-foreground: var(--presale-foreground);
  --color-pending: var(--pending);
  --color-pending-foreground: var(--pending-foreground);
  --shadow-card: var(--card-shadow);
}
```

Com isso, as classes saem dos nomes do domínio: `bg-presale text-presale-foreground` no selo de pré-venda, `bg-brand-soft` na capa padrão, `font-heading` nos títulos, `rounded-lg` nos cartões (16px), `rounded-md` nos campos (12px), `rounded-sm` nas capas e selos (8px) e `shadow-card` nos cartões.
