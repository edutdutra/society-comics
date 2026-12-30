import { z } from "zod";

/** Uma origem que nenhum endereço de verdade tem, para resolver o caminho. */
const BASE = "http://app.invalid";

/**
 * Para onde voltar depois de entrar: só um caminho interno. O caminho é
 * resolvido como o navegador o resolveria (que descarta tab e quebra de
 * linha, e lê `/\` como `//`), e só vale se continuar no próprio app.
 * Qualquer outro valor, inclusive vazio, vira `/`: um endereço de outro
 * site levaria quem entra para fora do app.
 */
export const ReturnPathSchema = z
  .string()
  .startsWith("/")
  .refine((path) => URL.canParse(path, BASE))
  .transform((path) => new URL(path, BASE))
  .refine((url) => url.origin === BASE)
  .transform((url) => `${url.pathname}${url.search}${url.hash}`)
  .catch("/");
