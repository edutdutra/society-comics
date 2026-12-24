import { z } from "zod";

/**
 * Os campos que o Backfill (ver GLOSSARY.md) sabe completar, pelo nome
 * deles em `missingFields`. O "Conteúdo original" traz as Issues e o
 * pendente junto; os outros são copiados do produto como estão.
 */
export const BACKFILLED_FIELDS = [
  "isbn",
  "publisherCollection",
  "pages",
  "binding",
  "releaseDate",
  "authors",
  "editorial",
  "isPreSale",
  "coverUrl",
  "originalContent",
] as const;

export type BackfilledField = (typeof BACKFILLED_FIELDS)[number];

/** O resultado de um Backfill: o que a fonte completou e o que continua faltando. */
export const BackfillResultSchema = z.object({
  /** Os campos que faltavam e foram completados agora. */
  filled: z.array(z.enum(BACKFILLED_FIELDS)),
  /** Quantas capas de Variants sem capa foram completadas agora. */
  variantCovers: z.number().int().nonnegative(),
  /** Os campos que continuam faltando, pelo nome em `missingFields`. */
  missingFields: z.array(z.string()),
});

export type BackfillResult = z.output<typeof BackfillResultSchema>;
