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

  // Texto

  /** Espaços em branco dentro de uma linha (tudo menos a quebra de linha). */
  static readonly INLINE_WHITESPACE = /[^\S\n]+/g;
  /** Fim de linha, Unix ou Windows. */
  static readonly LINE_END = /\r?\n/;

  // URL

  /** Uma URL absoluta, com esquema (`https:`, `mailto:`…). */
  static readonly ABSOLUTE_URL = /^[a-z][a-z\d+.-]*:/i;
  /** Barras no começo e no fim de um caminho. */
  static readonly EDGE_SLASHES = /^\/+|\/+$/g;
  /** Parâmetros de rastreio, que não mudam o que a URL mostra. */
  static readonly TRACKING_PARAM = /^(?:utm_.+|gclid|fbclid)$/;
  /** O host de uma connection string; o grupo 1 é o host, sem usuário e senha. */
  static readonly CONNECTION_STRING_HOST = /^[^:]+:\/\/(?:[^@/]*@)?([^/?]+)/;

  // Data

  /** Data `AAAA-MM-DD`, com ou sem horário depois; o grupo 1 é a data. */
  static readonly DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/;

  // Erros de conexão com o Mongo Atlas

  /** O IP não está liberado no Network Access. */
  static readonly MONGO_IP_BLOCKED =
    /SSL alert number 80|tlsv1 alert internal error/i;
  /** Usuário ou senha incorretos. */
  static readonly MONGO_BAD_AUTH = /bad auth|authentication failed/i;
  /** Host do cluster não encontrado no DNS. */
  static readonly MONGO_HOST_NOT_FOUND = /ENOTFOUND|querySrv/i;
}
