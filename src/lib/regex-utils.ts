/**
 * Todas as expressões regulares do projeto, com nome e descrição. Quem usa
 * lê o nome (`RegexUtils.HTML_TAG`), não o padrão.
 *
 * As com a flag `g` servem para `replace`/`split`; não use `test` nem `exec`
 * nelas, porque guardam estado (`lastIndex`) entre chamadas.
 */
export class RegexUtils {
  // HTML

  /** Tags que encerram uma linha no texto: `<br>` e o fechamento de blocos. */
  static readonly LINE_BREAK_TAG = /<br\s*\/?>|<\/(?:p|div|li|h[1-6]|tr)\s*>/gi;
  /** Qualquer tag HTML. */
  static readonly HTML_TAG = /<[^>]*>/g;
  /**
   * Uma célula de tabela com rótulo em `data-th`, como na tabela de
   * detalhes de um produto: o grupo 1 é o rótulo (com entidades HTML) e o
   * 2, o conteúdo da célula.
   */
  static readonly LABELED_TABLE_CELL =
    /<td\b[^>]*\bdata-th="([^"]*)"[^>]*>([\s\S]*?)<\/td>/gi;
  /** Um bloco JSON-LD (`<script type="application/ld+json">`): o grupo 1 é o conteúdo. */
  static readonly JSON_LD_SCRIPT =
    /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
  /** Um JSON-LD de produto: `"@type": "Product"`. */
  static readonly JSON_LD_PRODUCT_TYPE = /"@type"\s*:\s*"Product"/;
  /**
   * A primeira imagem de um JSON-LD (`"image": ["…"]`), sem interpretar o
   * resto do bloco, que traz a sinopse: o grupo 1 é a URL, ainda com os
   * escapes do JSON.
   */
  static readonly JSON_LD_FIRST_IMAGE =
    /"image"\s*:\s*\[\s*"((?:[^"\\]|\\.)*)"/;

  // Texto

  /** Espaços em branco dentro de uma linha (tudo menos a quebra de linha). */
  static readonly INLINE_WHITESPACE = /[^\S\n]+/g;
  /** Uma vírgula ou quebra de linha, com os espaços em volta: separa os itens de uma lista escrita. */
  static readonly LIST_SEPARATOR = /\s*[,\n]\s*/;
  /** Fim de linha, Unix ou Windows. */
  static readonly LINE_END = /\r?\n/;
  /** Um inteiro positivo escrito só com dígitos, sem zero à esquerda (`1`, `24`). */
  static readonly POSITIVE_INTEGER = /^[1-9]\d*$/;
  /** Um inteiro não negativo escrito só com dígitos (`0`, `007`, `24`). */
  static readonly DIGITS = /^\d+$/;

  // Mongo

  /** Um ObjectId escrito em hexadecimal, com 24 dígitos. */
  static readonly OBJECT_ID_HEX = /^[\da-f]{24}$/i;

  // URL

  /** Uma URL absoluta, com esquema (`https:`, `mailto:`…). */
  static readonly ABSOLUTE_URL = /^[a-z][a-z\d+.-]*:/i;
  /** Barras no começo e no fim de um caminho. */
  static readonly EDGE_SLASHES = /^\/+|\/+$/g;
  /** Parâmetros de rastreio, que não mudam o que a URL mostra. */
  static readonly TRACKING_PARAM = /^(?:utm_.+|gclid|fbclid)$/;
  /** Parâmetro de valor múltiplo, `nome[0]`; o grupo 1 é o nome. */
  static readonly ARRAY_PARAM = /^(.+)\[\d+\]$/;
  /** Faixa de preço da Panini, `<de>-<até>`, com uma das pontas opcional (`100-`); os grupos 1 e 2 são as pontas. */
  static readonly PRICE_RANGE = /^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/;
  /** SKU de assinatura da Panini: `SUB` seguido só de números. */
  static readonly PANINI_SUBSCRIPTION_SKU = /^SUB\d+$/;
  /**
   * SKU da Panini de capa variante (`V…`) ou de reimpressão (`R…`); o grupo
   * 1 é o código-base, e o grupo 2, o sufixo (`ABATM007V2` → `ABATM007`, `V2`).
   */
  static readonly PANINI_VARIANT_OR_REPRINT_SKU =
    /^([A-Z]{5}\d{3})(V\d*|R\d*)$/;
  /** O sufixo de capa variante no nome de um produto da Panini (` - Capa Variante 2`). */
  static readonly PANINI_VARIANT_TITLE_SUFFIX =
    /\s*[-\u2013\u2014]\s*Capa Variante.*$/i;
  /**
   * Numeração "do total" no título da Panini (`A Saga Do Batman Vol. 15/71`,
   * `A Saga Da Liga Da Justiça 01/24`): `name` é o que vem antes, `number`
   * o número depois da barra, e `rest` o que vem depois.
   */
  static readonly PANINI_TITLE_NUMBER_OF_TOTAL =
    /^(?<name>.+?)\s+(?:Vol(?:\.|ume)?\s*)?\d+\/(?<number>\d+)(?<rest>.*)$/i;
  /**
   * Volume no título da Panini (`Sandman Apresenta Vol. 6: Garotos…`):
   * `name` é o que vem antes, `number` o do volume, e `rest` o que vem depois.
   */
  static readonly PANINI_TITLE_VOLUME =
    /^(?<name>.+?)\s+Vol(?:\.|ume)?\s*(?<number>\d+)(?<rest>.*)$/i;
  /**
   * Número no fim do título da Panini, talvez depois de um traço
   * (`Absolute Batman 03`, `Batman: Silêncio 2 - 02`): `name` é o que vem antes.
   */
  static readonly PANINI_TITLE_TRAILING_NUMBER =
    /^(?<name>.+?)(?:\s+[-\u2013\u2014])?\s+(?<number>\d+)$/;
  /** O host de uma connection string; o grupo 1 é o host, sem usuário e senha. */
  static readonly CONNECTION_STRING_HOST = /^[^:]+:\/\/(?:[^@/]*@)?([^/?]+)/;

  // Data

  /** Data `AAAA-MM-DD`, com ou sem horário depois; o grupo 1 é a data. */
  static readonly DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/;

  // "Conteúdo original" da fonte (ver o intérprete no importador)

  /** Separa os trechos do texto: `;` ou quebra de linha. */
  static readonly FRAGMENT_SEPARATOR = /[;\n]/;
  /** Quebra de linha antes de uma continuação de números (`84\n-86`). */
  static readonly CONTINUATION_LINE_BREAK = /\n(?=\s*[-/,]\s*\d)/g;
  /** Pontuação e espaços sobrando nas pontas de um trecho. */
  static readonly EDGE_PUNCTUATION = /^[\s,;.]+|[\s,;.]+$/g;
  /** Marcador de parte de uma Issue: `(I)`, `(II)`, `(II,III)`, `(II-III)`. */
  static readonly PART_MARKER = /\s*\((?:[IVX]+\s*[,-]\s*)*[IVX]+\)/g;
  /** Termo que indica um encadernado estrangeiro, que não é uma Issue. */
  static readonly BOUND_EDITION =
    /\b(?:TPB|HC|Vol|Omnibus|Deluxe Edition|Absolute Edition|Compendium)\b/i;
  /** Separa as Series de um trecho (vírgula, `e`, `E` ou `and`); o grupo guarda o separador. */
  static readonly SERIES_SEPARATOR = /(\s*,\s*|\s+(?:e|E|and)\s+)/;
  /** Um texto que é só números, intervalos e `/`. */
  static readonly ONLY_NUMBERS = /^#?[\d\s/-]+$/;
  /** Um texto que termina num número. */
  static readonly ENDS_WITH_NUMBER = /\d$/;
  /**
   * Um pedaço `<título> [#]<números>` (a Series e as suas Issues): os
   * números são valores ou intervalos `a-b`, com ou sem `#`, separados por
   * `,`, `/`, `e`, `E` ou `and`.
   */
  static readonly ISSUE_PIECE =
    /^(?<title>.+?)(?:\s*#\s*|\s+)(?<numbers>\d+(?:\s*-\s*#?\d+)?(?:\s*(?:,|\/|\s(?:e|E|and)\s)\s*#?\d+(?:\s*-\s*#?\d+)?)*)$/;
  /** Um título com o ano de início entre parênteses no fim: `Batman (2016)`. */
  static readonly TITLE_WITH_YEAR = /^(?<title>.+?)\s*\((?<year>\d{4})\)$/;
  /** Separador entre os números de uma lista: `,`, `/`, `e`, `E` ou `and`. */
  static readonly NUMBER_SEPARATOR = /\s*(?:,|\/|\s(?:e|E|and)\s)\s*/;
  /** Um intervalo de números `a-b`; os grupos 1 e 2 são as pontas. */
  static readonly NUMBER_RANGE = /^#?(\d+)\s*-\s*#?(\d+)$/;
  /** Um número com `#` opcional; o grupo 1 é o número sem os zeros à esquerda. */
  static readonly ISSUE_NUMBER = /^#?0*(\d+)$/;
  /** Uma letra, de qualquer alfabeto. */
  static readonly LETTER = /\p{L}/u;
  /** Um parêntese, de abrir ou de fechar. */
  static readonly PARENTHESIS = /[()]/;

  // Tipografia

  /** Aspas simples e apóstrofos tipográficos (`’`, `‘`, `‛`, `′`). */
  static readonly TYPOGRAPHIC_APOSTROPHE = /[\u2018\u2019\u201B\u2032]/g;
  /** Marcas combinantes (acentos, cedilha) que sobram depois de `normalize("NFD")`. */
  static readonly COMBINING_MARK = /\p{M}/gu;
  /** Uma marca combinante, para testar se há alguma (sem `g`, `test` não guarda estado). */
  static readonly ANY_COMBINING_MARK = /\p{M}/u;
  /**
   * Uma palavra curta típica do português (`do`, `da`, `de`, `com`…),
   * inteira e em qualquer caixa: `As Aventuras Do Superman`, não `Dceased`.
   */
  static readonly PORTUGUESE_SHORT_WORD =
    /(?<!\p{L})(?:dos?|das?|de|nos?|nas?|os|as|em|por|para|com)(?!\p{L})/iu;
  /**
   * O `e` do português, inteiro e minúsculo: `Superman e Lois`. Maiúsculo
   * e sozinho, é letra de sigla ou de nome (`S.T.R.I.P.E.`, `Mister E`).
   */
  static readonly PORTUGUESE_AND = /(?<!\p{L})e(?!\p{L})/u;
  /** Sequência de espaços em branco. */
  static readonly WHITESPACE_RUN = /\s+/g;
  /** O que separa palavras: tudo que não é letra nem número. */
  static readonly NON_WORD_RUN = /[^\p{L}\p{N}]+/u;
  /** Um caractere com sentido especial numa regex. */
  static readonly REGEX_SPECIAL_CHAR = /[.*+?^${}()|[\]\\]/g;
  /**
   * Uma barra invertida que escapa o caractere seguinte (o grupo 1), como
   * o markdown do Notion faz numa URL: `\?`, `\=`, `\&`.
   */
  static readonly BACKSLASH_ESCAPE = /\\(.)/g;
  /** Pontuação no fim de um texto. */
  static readonly TRAILING_PUNCTUATION = /[\s.,;:!?]+$/;
  /** Hífens e travessões tipográficos (`‐`, `–`, `—`, `−`…). */
  static readonly TYPOGRAPHIC_DASH = /[\u2010-\u2015\u2212]/g;

  // Erros de conexão com o Mongo Atlas

  /** O IP não está liberado no Network Access. */
  static readonly MONGO_IP_BLOCKED =
    /SSL alert number 80|tlsv1 alert internal error/i;
  /** Usuário ou senha incorretos. */
  static readonly MONGO_BAD_AUTH = /bad auth|authentication failed/i;
  /** Host do cluster não encontrado no DNS. */
  static readonly MONGO_HOST_NOT_FOUND = /ENOTFOUND|querySrv/i;

  /** O texto como regex que casa com ele ao pé da letra: `a.b` → `a\.b`. */
  static escape(text: string): string {
    return text.replace(RegexUtils.REGEX_SPECIAL_CHAR, "\\$&");
  }
}
