import { decodeHTML } from "entities";

/** Tags que encerram uma linha: viram quebra de linha antes de sumir. */
const LINE_BREAK_TAGS = /<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)\s*>/gi;

/**
 * Transforma o "Conteúdo original" da fonte (HTML) em texto: quebras de
 * bloco viram quebras de linha, as demais tags somem (pedaços de tags
 * vizinhas se juntam sem espaço, como a fonte os escreveu) e as entidades
 * são decodificadas. Espaços repetidos e linhas vazias são descartados.
 */
export function htmlToText(html: string): string {
  return decodeHTML(html.replace(LINE_BREAK_TAGS, "\n").replace(/<[^>]*>/g, ""))
    .split(/\r?\n/)
    .map((line) => line.replace(/[^\S\n]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}
