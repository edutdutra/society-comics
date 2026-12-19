import { z } from "zod";
import {
  PublicationSummaryFromDocumentSchema,
  PublicationSummarySchema,
} from "@/server/schemas/catalog/publication-summary";

/** Uma página da lista, com o total de Publications que casam com a busca. */
export const PublicationPageSchema = z.object({
  items: z.array(PublicationSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalPages: z.number().int().nonnegative(),
});

/**
 * Do resultado da consulta (as Publications gravadas da página e o total)
 * para a página da lista: resume cada item e calcula `totalPages`.
 */
export const PublicationPageFromResultSchema = z
  .object({
    items: z.array(PublicationSummaryFromDocumentSchema),
    total: z.number().int().nonnegative(),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
  })
  .transform((result) => ({
    ...result,
    totalPages: Math.ceil(result.total / result.pageSize),
  }))
  .pipe(PublicationPageSchema);

export type PublicationPage = z.output<typeof PublicationPageSchema>;
