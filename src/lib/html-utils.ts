import { decodeHTML } from "entities";

/** Tags que encerram uma linha no texto: `<br>` e o fechamento de blocos. */
export const LINE_BREAK_TAG_REGEX =
  /<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)\s*>/gi;
/** Qualquer tag HTML. */
export const HTML_TAG_REGEX = /<[^>]*>/g;
/** Espaços em branco dentro de uma linha (tudo menos a quebra de linha). */
export const INLINE_WHITESPACE_REGEX = /[^\S\n]+/g;
/** Fim de linha, Unix ou Windows. */
export const LINE_END_REGEX = /\r?\n/;

export class HtmlUtils {
  /**
   * Converte HTML em texto: blocos e `<br>` viram quebras de linha, as tags
   * somem, as entidades são decodificadas e as linhas vazias saem.
   */
  static toText(html: string): string {
    const withoutTags = html
      .replace(LINE_BREAK_TAG_REGEX, "\n")
      .replace(HTML_TAG_REGEX, "");
    return decodeHTML(withoutTags)
      .split(LINE_END_REGEX)
      .map((line) => line.replace(INLINE_WHITESPACE_REGEX, " ").trim())
      .filter((line) => line.length > 0)
      .join("\n");
  }
}
