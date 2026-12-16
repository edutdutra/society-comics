import { HtmlUtils } from "@/lib/html-utils";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";

/** Mais números que isso num intervalo é erro de digitação, não uma lista. */
const MAX_RANGE_SIZE = 300;

/** Uma Issue reconhecida no texto, antes de existir no Catalog. */
export type IssueCandidate = {
  title: string;
  startYear: number | null;
  /** `null` para uma Issue sem número. */
  number: string | null;
  /** O trecho do texto de onde ela saiu, como vai para `unparsed` se a Series for rejeitada. */
  piece: string;
};

export type ParsedOriginalContent = {
  /** O texto sem HTML, como fica guardado na Publication; `null` se a fonte não o entregou. */
  text: string | null;
  candidates: IssueCandidate[];
  /** Trechos que não deu para interpretar. */
  unparsed: string[];
};

/**
 * Intérprete do "Conteúdo original": o texto livre da fonte que lista as
 * Issues de uma Publication (ex.: `Batman (2016) 45-50; DC Nation (2018) 0`).
 * As regras estão na spec 0001.
 */
export class OriginalContentParser {
  static parse(html: string | undefined): ParsedOriginalContent {
    if (html === undefined) return { text: null, candidates: [], unparsed: [] };

    const text = HtmlUtils.toText(html);
    const candidates: IssueCandidate[] = [];
    const unparsed: string[] = [];
    for (const fragment of OriginalContentParser.fragments(text)) {
      if (RegexUtils.BOUND_EDITION.test(fragment)) {
        unparsed.push(fragment);
        continue;
      }
      const withoutParts = fragment
        .replace(RegexUtils.PART_MARKER, "")
        .replace(RegexUtils.EDGE_PUNCTUATION, "");
      for (const piece of OriginalContentParser.splitSeries(withoutParts)) {
        const parsed = OriginalContentParser.parsePiece(piece);
        if (parsed) candidates.push(...parsed);
        else unparsed.push(piece);
      }
    }
    return { text, candidates, unparsed };
  }

  /**
   * A chave que identifica uma Series: título normalizado + `|` + ano (ou
   * nada). Ignora acentos, caixa, espaços repetidos, tipografia e a
   * pontuação do fim, para que `Teen Titans GO!` e `Teen Titans Go` sejam a
   * mesma Series.
   */
  static seriesKey(title: string, startYear: number | null): string {
    return `${TextUtils.toComparable(title)}|${startYear ?? ""}`;
  }

  /**
   * Se o título parece português: tem acento, `ç`, uma palavra curta como
   * `do`, `da` ou `de`, ou o `e` minúsculo. A Panini às vezes traduz o nome da Series
   * (`As Aventuras Do Superman`); um falso positivo só deixa a Publication
   * pendente.
   */
  static looksPortuguese(title: string): boolean {
    return (
      TextUtils.hasDiacritics(title) ||
      RegexUtils.PORTUGUESE_SHORT_WORD.test(title) ||
      RegexUtils.PORTUGUESE_AND.test(title)
    );
  }

  /** Os trechos do texto, separados por `;` e quebra de linha, já limpos. */
  private static fragments(text: string): string[] {
    const clean = OriginalContentParser.unwrap(
      TextUtils.plainTypography(text)
        .replace(RegexUtils.CONTINUATION_LINE_BREAK, "")
        .trim(),
    );
    return clean
      .split(RegexUtils.FRAGMENT_SEPARATOR)
      .map((fragment) => fragment.replace(RegexUtils.EDGE_PUNCTUATION, ""))
      .filter((fragment) => fragment.length > 0);
  }

  /** Tira os parênteses que envolvem o texto todo: `(Batman (2016) 1)`. */
  private static unwrap(text: string): string {
    if (!text.startsWith("(")) return text;
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
      if (text[i] === "(") depth++;
      if (text[i] === ")") depth--;
      if (depth === 0) {
        return i === text.length - 1
          ? OriginalContentParser.unwrap(text.slice(1, -1).trim())
          : text;
      }
    }
    return text;
  }

  /**
   * Divide um trecho nas Series que ele cita. Uma vírgula, `e` ou `and`
   * começa uma Series nova só quando o que vem antes termina num número e o
   * que vem depois não é só número: `Batman (2016) 151, Detective Comics
   * (2016) 1` divide; `61-63, 66-69`, `Infinity, Inc. 18` e `Batman and
   * Robin (2011) 1` não.
   */
  private static splitSeries(fragment: string): string[] {
    // com o grupo de captura, o split alterna pedaço, separador, pedaço…
    const parts = fragment.split(RegexUtils.SERIES_SEPARATOR);
    const pieces: string[] = [];
    let current = parts[0] ?? "";
    for (let i = 1; i + 1 < parts.length; i += 2) {
      const separator = parts[i] ?? "";
      const next = parts[i + 1] ?? "";
      if (
        RegexUtils.ENDS_WITH_NUMBER.test(current) &&
        !RegexUtils.ONLY_NUMBERS.test(next)
      ) {
        pieces.push(current);
        current = next;
      } else {
        current += separator + next;
      }
    }
    pieces.push(current);
    return pieces;
  }

  /**
   * As Issues de um pedaço `<título> [(<ano>)] [#]<números>`, ou `null` se
   * ele está fora do formato. Sem números, é uma Issue sem número.
   */
  private static parsePiece(piece: string): IssueCandidate[] | null {
    const groups = piece.match(RegexUtils.ISSUE_PIECE)?.groups;
    const { title, startYear } = OriginalContentParser.splitYear(
      groups?.title ?? piece,
    );
    if (!OriginalContentParser.isTitle(title)) return null;
    if (!groups?.numbers) return [{ title, startYear, number: null, piece }];

    const numbers = OriginalContentParser.expandNumbers(groups.numbers);
    if (!numbers) return null;
    return numbers.map((number) => ({ title, startYear, number, piece }));
  }

  /** Um título tem alguma letra e nenhum parêntese que sobrou do ano. */
  private static isTitle(title: string): boolean {
    return RegexUtils.LETTER.test(title) && !RegexUtils.PARENTHESIS.test(title);
  }

  /** Separa o ano de início do título: `Batman (2016)` → `Batman`, 2016. */
  private static splitYear(raw: string): {
    title: string;
    startYear: number | null;
  } {
    const { title, year } = raw.match(RegexUtils.TITLE_WITH_YEAR)?.groups ?? {};
    if (!title || !year) return { title: raw, startYear: null };
    return { title, startYear: Number(year) };
  }

  /** `45-47, 50` → `["45", "46", "47", "50"]`; `null` se um intervalo está invertido ou é grande demais. */
  private static expandNumbers(list: string): string[] | null {
    const numbers: string[] = [];
    for (const item of list.split(RegexUtils.NUMBER_SEPARATOR)) {
      const range = item.match(RegexUtils.NUMBER_RANGE);
      if (!range) {
        // como texto, para não arredondar um número grande demais
        const number = item.match(RegexUtils.ISSUE_NUMBER)?.[1];
        if (!number) return null;
        numbers.push(number);
        continue;
      }
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (to < from || to - from + 1 > MAX_RANGE_SIZE) return null;
      for (let n = from; n <= to; n++) numbers.push(String(n));
    }
    return numbers;
  }
}
