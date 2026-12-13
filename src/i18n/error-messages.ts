import type { ErrorCode } from "@/server/errors";
import type messages from "./messages/pt-BR.json";

type TranslatedCode = keyof (typeof messages)["Errors"];
type MissingTranslation = Exclude<ErrorCode, TranslatedCode>;

/**
 * Trava de compilação: se existir um ErrorCode (src/server/errors.ts) sem
 * tradução em `Errors` no pt-BR.json, o typecheck falha aqui apontando
 * quais códigos faltam.
 */
export const everyErrorCodeIsTranslated: [MissingTranslation] extends [never]
  ? true
  : { missingTranslations: MissingTranslation } = true;
