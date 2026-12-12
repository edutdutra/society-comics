---
name: issues
description: Quebra um PRD (e sua spec) em issues do GitHub, fatias verticais com bloqueios explícitos.
disable-model-invocation: true
---

Quebre o PRD indicado no argumento (número ou caminho) em **tracer bullets**: fatias verticais publicadas como issues no GitHub.

1. **Contexto.** Leia o PRD, a spec (se houver), o glossário, os ADRs da área e o código atual. Procure prefactors que tornem a implementação fácil: eles viram as primeiras fatias.

2. **Fatias.** Cada fatia:
   - atravessa todas as camadas necessárias (domínio, API, página, testes) num caminho estreito porém completo;
   - é demonstrável ou verificável sozinha;
   - cabe numa única sessão de contexto;
   - declara quais outras fatias a **bloqueiam**.

3. **Revisão.** Mostre a lista numerada (título, bloqueada por, o que entrega) e pergunte ao usuário sobre granularidade, bloqueios e se algo deve ser unido ou dividido. Itere até ele aprovar.

4. **Publicação.** Crie as issues com `gh issue create`, na ordem dos bloqueios (bloqueadoras primeiro, para poder referenciar `#N`), com label `slice`, título em português usando os termos do glossário e o corpo abaixo. Termina quando todas as fatias aprovadas existem no GitHub.

5. **Registro.** Preencha o campo **Issues** do PRD com os links e mude o status do item no ROADMAP para `em andamento`.

Corpo da issue:

```md
## PRD

docs/prd/NNNN-slug.md (e spec, se houver)

## O que construir

O comportamento de ponta a ponta que esta fatia faz funcionar, do ponto de vista de quem usa.

## Critérios de aceite

- [ ] Critério verificável 1
- [ ] Critério verificável 2

## Bloqueada por

- #N, ou "Nenhuma: pode começar já"
```
