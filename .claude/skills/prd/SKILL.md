---
name: prd
description: Entrevista sobre uma ideia de funcionalidade e escreve o PRD em docs/prd/.
disable-model-invocation: true
---

Transforme a ideia passada como argumento (ou um item do [ROADMAP](../../../docs/ROADMAP.md)) num PRD.

1. **Contexto.** Leia [GLOSSARY.md](../../../GLOSSARY.md), os ADRs em `docs/adr/`, os PRDs existentes em `docs/prd/` e as notas do item no ROADMAP. Termina quando você sabe quais termos e decisões já existentes tocam a ideia.

2. **Entrevista.** Chame a skill `grilling` para fechar o *quê* e o *porquê* da funcionalidade, e a skill `domain-modeling` para manter o glossário e os ADRs em dia durante a conversa. Mantenha a entrevista no nível de produto; perguntas de *como implementar* ficam para o `/spec`. Termina quando a fronteira de decisões está vazia e o usuário confirma o entendimento.

3. **Escrita.** Copie [docs/prd/TEMPLATE.md](../../../docs/prd/TEMPLATE.md) para `docs/prd/NNNN-slug.md`, com NNNN sendo o próximo número livre (4 dígitos), e preencha cada seção com os termos do glossário. As histórias de usuário cobrem todos os caminhos discutidos, inclusive erros e bordas. Status: `aprovado` depois que o usuário revisar.

4. **Roadmap.** Atualize a linha correspondente em `docs/ROADMAP.md` (status `em PRD` e link para o PRD), ou adicione uma linha se a ideia for nova.

5. **Próximo passo.** Diga ao usuário se a funcionalidade pede `/spec` (modelo de dados novo, integração externa, regra de integridade delicada) ou se pode ir direto para `/issues`.
