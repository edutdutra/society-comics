import { z } from "zod";
import { PublicationSchema } from "@/server/schemas/models/publication";

/** Uma Publication como aparece na lista. */
export const PublicationSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  isPreSale: z.boolean(),
  pending: z.boolean(),
  /** A capa principal mais as variantes. */
  coverCount: z.number().int().positive(),
  publisherCollection: z
    .object({ name: z.string(), number: z.string().nullable() })
    .nullable(),
});

/**
 * Da Publication gravada para o item da lista: o transform fica aqui, fora
 * do service. Lê só os campos que usa, para um campo que a lista não mostra
 * não derrubar a página.
 */
export const PublicationSummaryFromDocumentSchema = PublicationSchema.pick({
  _id: true,
  title: true,
  coverUrl: true,
  isPreSale: true,
  pending: true,
  variants: true,
  publisherCollection: true,
})
  .transform((doc) => ({
    id: doc._id.toHexString(),
    title: doc.title,
    coverUrl: doc.coverUrl,
    isPreSale: doc.isPreSale,
    pending: doc.pending,
    coverCount: 1 + doc.variants.length,
    publisherCollection: doc.publisherCollection && {
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    },
  }))
  .pipe(PublicationSummarySchema);

export type PublicationSummary = z.output<typeof PublicationSummarySchema>;
