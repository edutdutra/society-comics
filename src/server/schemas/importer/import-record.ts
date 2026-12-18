import { z } from "zod";
import {
  PriceSchema,
  PublicationSourceSchema,
  PublisherCollectionSchema,
} from "@/server/schemas/models/publication";

/**
 * O que o produto é em relação à Publication: a capa principal, uma capa
 * variante ou uma reimpressão. Quem sabe ler isso é a fonte.
 */
export const ImportRecordKindSchema = PublicationSourceSchema.shape.kind;

/**
 * O que um importador entrega para cada produto da fonte. A classe base
 * (`ImporterService`) valida cada registro antes de usá-lo.
 */
export const ImportRecordSchema = z.object({
  sku: z.string().min(1),
  /** Código-base: o mesmo para a capa principal, as variantes e as reimpressões. */
  code: z.string().min(1),
  kind: ImportRecordKindSchema,
  /** Endereço completo do produto na loja. */
  url: z.url(),
  title: z.string().min(1),
  isbn: z.string().min(1).optional(),
  publisherCollection: PublisherCollectionSchema.extend({
    number: z.string().min(1).optional(),
  }).optional(),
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
export type ImportRecordKind = z.infer<typeof ImportRecordKindSchema>;

/** O registro antes da validação: os campos com valor padrão são opcionais. */
export type ImportRecordInput = z.input<typeof ImportRecordSchema>;
