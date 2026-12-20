import { RegexUtils } from "@/lib/regex-utils";

export class TextUtils {
  private static readonly COLLATOR = new Intl.Collator("pt-BR");

  /**
   * Compara dois textos como uma pessoa, para `sort`: acentos e caixa não
   * mandam na ordem (`Ártemis` antes de `Asa`).
   */
  static compare(a: string, b: string): number {
    return TextUtils.COLLATOR.compare(a, b);
  }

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

  /**
   * As palavras do texto para buscar: comparáveis (sem acento, em
   * minúsculas) e sem pontuação. `Batman: Ano Um` dá `batman`, `ano`, `um`.
   */
  static toSearchWords(text: string): string[] {
    return TextUtils.toComparable(text)
      .split(RegexUtils.NON_WORD_RUN)
      .filter((word) => word.length > 0);
  }

  /** Se o texto tem acento ou cedilha. */
  static hasDiacritics(text: string): boolean {
    return RegexUtils.ANY_COMBINING_MARK.test(text.normalize("NFD"));
  }
}
