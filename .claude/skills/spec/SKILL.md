---
name: spec
description: Escreve a spec técnica (como implementar) de um PRD em docs/specs/.
disable-model-invocation: true
---

Produza a spec técnica do PRD indicado no argumento (número ou caminho). Se não houver argumento, use o PRD mais recente com status `aprovado`.

1. **Contexto.** Leia o PRD inteiro, o [GLOSSARY.md](../../../GLOSSARY.md), os ADRs em `docs/adr/` e o código das áreas que a funcionalidade toca (`src/modules`, `src/server/api`, `src/app`). Termina quando você sabe quais módulos, rotas e páginas mudam.

2. **Seams.** Proponha onde a funcionalidade será testada, preferindo seams existentes e o mais alto possível (ver CLAUDE.md, seção Testes). Confirme os seams com o usuário antes de seguir.

3. **Decisões técnicas.** Feche com o usuário, via skill `grilling`, as escolhas que o PRD deixa em aberto: modelo de dados, interfaces, contratos de API, tratamento de erro. Decisão difícil de reverter e surpreendente vira ADR (skill `domain-modeling`). Termina quando cada seção do template tem conteúdo decidido, não suposto.

4. **Escrita.** Copie [docs/specs/TEMPLATE.md](../../../docs/specs/TEMPLATE.md) para `docs/specs/NNNN-slug.md`, com o mesmo número do PRD. Descreva formatos e contratos; deixe caminhos de arquivo e código completo de fora, porque envelhecem rápido. Atualize o campo **Spec** do PRD com o link.
