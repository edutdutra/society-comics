---
name: implement
description: Implementa uma issue do GitHub com TDD numa branch própria e abre o PR.
disable-model-invocation: true
---

Implemente a issue passada como argumento (`#N` ou número).

1. **Issue.** Leia com `gh issue view N --comments`, diga o título ao usuário e leia o PRD e a spec que ela referencia. Se alguma issue listada em "Bloqueada por" ainda estiver aberta, pare e avise.

2. **Branch.** A partir da `main` atualizada, crie `issue-N/<título-curto-em-inglês>` (ex.: `issue-29/filter-and-sort`; regra no CLAUDE.md).

3. **Implementação.** Chame a skill `tdd` e trabalhe nos seams definidos na spec (ou, sem spec, nos seams descritos no CLAUDE.md). Rode o typecheck e o arquivo de teste em foco com frequência. Termina quando cada critério de aceite da issue tem um teste verde que o comprova.

4. **Verificação.** `pnpm check` verde; `pnpm test:e2e` verde se tocou em páginas.

5. **Revisão.** Chame a skill `code-review` sobre a branch contra a `main` e corrija o que for real.

6. **Entrega.** Faça commit (mensagem em inglês, convencional, com escopo `issue-N` e `Closes #N`; ex.: `feat(issue-6): …`), push da branch e abra o PR com a skill `pr`, em português, referenciando a issue.
