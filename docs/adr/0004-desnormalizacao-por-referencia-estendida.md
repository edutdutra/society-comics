# Desnormalização por referência estendida

Um documento que referencia outro guarda, junto com o id, uma cópia dos campos que mais se leem do referenciado: uma Issue embute o título e o ano da sua Series, e uma Publication embute as Issues que reúne, cada uma com a sua Series. Assim, as leituras mais comuns saem de um documento só, sem `$lookup`, que fica caro conforme as coleções crescem. Escolhemos isso em vez de só referenciar por id (ADR 0002) porque, neste domínio, ler é constante e mudar o dado copiado é raro (acontece por Correction).

## Consequences

- A coleção do referenciado continua sendo a fonte da verdade. As cópias só mudam junto com ela, pelo mesmo código que a altera (`updateMany` nas coleções que embutem), e essa propagação precisa de teste.
- Não se embute o que cresce sem limite, como a lista de Publications de uma Issue. A consulta inversa usa um índice multikey no id embutido.
- O mesmo padrão vale para o resto do app, com uma exceção: a Collection e a Wishlist não copiam a Publication e leem por `$lookup` (ADR 0006), porque precisariam copiar quase o documento inteiro.
