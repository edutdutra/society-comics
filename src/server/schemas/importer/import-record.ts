import { z } from "zod";
import {
  PriceSchema,
  SourceCollectionSchema,
} from "@/server/schemas/models/publication";

/**
 * O que um importador entrega para cada produto da fonte. A classe base
 * (`ImporterService`) valida cada registro antes de usá-lo.
 */
export const ImportRecordSchema = z.object({
  sku: z.string().min(1),
  urlKey: z.string().min(1),
  title: z.string().min(1),
  isbn: z.string().min(1).optional(),
  sourceCollection: SourceCollectionSchema.optional(),
  sourceCollectionNumber: z.string().min(1).optional(),
  pages: z.number().int().positive().optional(),
  binding: z.string().min(1).optional(),
  releaseDate: z.iso.date().optional(),
  authors: z.array(z.string().min(1)).default([]),
  editorial: z.string().min(1).optional(),
  isPreSale: z.boolean().default(false),
  coverUrl: z.url().optional(),
  price: PriceSchema.optional(),
  /** "Conteúdo original" bruto da fonte, possivelmente com HTML. */
  originalContentHtml: z.string().optional(),
  /** Campos que a fonte não conseguiu entregar. */
  missingFields: z.array(z.string()).default([]),
});

export type ImportRecord = z.infer<typeof ImportRecordSchema>;

/** O registro antes da validação: os campos com valor padrão são opcionais. */
export type ImportRecordInput = z.input<typeof ImportRecordSchema>;
