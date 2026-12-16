import { RegexUtils } from "@/lib/regex-utils";

export class TextUtils {
  /** Aspas simples tipográficas viram `'`; travessões viram `-`. */
  static plainTypography(text: string): string {
    return text
      .replace(RegexUtils.TYPOGRAPHIC_APOSTROPHE, "'")
      .replace(RegexUtils.TYPOGRAPHIC_DASH, "-");
  }

  /**
   * O texto para comparar com outro: ignora acentos, caixa, espaços
   * repetidos, tipografia e a pontuação do fim (`Teen Titans GO!` e
   * `teen titans go` dão o mesmo).
   */
  static toComparable(text: string): string {
    return TextUtils.plainTypography(text.normalize("NFKC"))
      .normalize("NFD")
      .replace(RegexUtils.COMBINING_MARK, "")
      .replace(RegexUtils.WHITESPACE_RUN, " ")
      .trim()
      .toLowerCase()
      .replace(RegexUtils.TRAILING_PUNCTUATION, "");
  }

  /** Se o texto tem acento ou cedilha. */
  static hasDiacritics(text: string): boolean {
    return RegexUtils.ANY_COMBINING_MARK.test(text.normalize("NFD"));
  }
}
