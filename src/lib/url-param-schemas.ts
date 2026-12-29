import { z } from "zod";
import { RegexUtils } from "@/lib/regex-utils";

/**
 * Peças para ler os parâmetros de um endereço com Zod. Um parâmetro vem
 * sempre como texto, e um valor inválido não deve quebrar a página.
 */
export class UrlParamSchemas {
  /** O valor de uma caixa marcada num formulário GET. */
  static readonly CHECKED_VALUE = "1";

  /** Uma caixa marcada (`CHECKED_VALUE`), lida como `true`. */
  static readonly CHECKED = z
    .literal(UrlParamSchemas.CHECKED_VALUE)
    .transform(() => true as const);

  /** Um número escrito só com dígitos (nada de `1e3` ou `0x10`). */
  static readonly DIGITS = z
    .string()
    .regex(RegexUtils.POSITIVE_INTEGER)
    .transform(Number);

  /** O parâmetro opcional, ignorado quando é inválido. */
  static ignoreInvalid<T extends z.ZodType>(schema: T) {
    return schema.optional().catch(undefined);
  }
}
