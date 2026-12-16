import { decodeHTML } from "entities";
import { RegexUtils } from "@/lib/regex-utils";

export class HtmlUtils {
  /**
   * Converte HTML em texto: blocos e `<br>` viram quebras de linha, as tags
   * somem, as entidades são decodificadas e as linhas vazias saem.
   */
  static toText(html: string): string {
    const withoutTags = html
      .replace(RegexUtils.LINE_BREAK_TAG, "\n")
      .replace(RegexUtils.HTML_TAG, "");
    return decodeHTML(withoutTags)
      .split(RegexUtils.LINE_END)
      .map((line) => line.replace(RegexUtils.INLINE_WHITESPACE, " ").trim())
      .filter((line) => line.length > 0)
      .join("\n");
  }
}
