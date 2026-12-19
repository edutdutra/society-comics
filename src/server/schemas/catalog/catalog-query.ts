import { z } from "zod";

/** Ordens da lista de Publications. As de título e número entram na #29. */
export const CatalogSortSchema = z.enum(["recent"]);

/**
 * Número de página: a partir de 1. Acima do máximo, o deslocamento no banco
 * (`(página - 1) × 24`) deixaria de ser um inteiro que ele aceita.
 */
export const CatalogPageSchema = z.number().int().min(1).max(100_000);

/** O texto da busca, em caracteres: mais que isso não é uma busca de verdade. */
export const CATALOG_TEXT_MAX_LENGTH = 200;

/** O que a página de Publicações pede ao `CatalogService`. */
export const CatalogQuerySchema = z.object({
  /** O que a pessoa digitou na busca. Toda palavra precisa casar. */
  text: z.string().max(CATALOG_TEXT_MAX_LENGTH).optional(),
  sort: CatalogSortSchema,
  page: CatalogPageSchema,
});

export type CatalogSort = z.output<typeof CatalogSortSchema>;
export type CatalogQuery = z.output<typeof CatalogQuerySchema>;
