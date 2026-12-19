import { z } from "zod";
import {
  PublicationIssueFromRefSchema,
  PublicationIssueSchema,
} from "@/server/schemas/catalog/publication-issue";
import { PublicationSchema } from "@/server/schemas/models/publication";

/**
 * Tudo o que a página da Publication mostra. Um dado ausente vem `null`.
 * Preço e ISBN não saem: não aparecem na tela.
 */
export const PublicationDetailSchema = z.object({
  id: z.string(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  isPreSale: z.boolean(),
  pending: z.boolean(),
  /** Data sem hora: `2026-10-05`. */
  releaseDate: z.string().nullable(),
  pages: z.number().nullable(),
  binding: z.string().nullable(),
  authors: z.array(z.string()),
  editorial: z.string().nullable(),
  publisherCollection: z
    .object({ name: z.string(), number: z.string().nullable() })
    .nullable(),
  /** O produto na loja da fonte. */
  sourceUrl: z.string(),
  variants: z.array(
    z.object({ sku: z.string(), coverUrl: z.string().nullable() }),
  ),
  /** Na ordem da Publication. */
  contents: z.array(PublicationIssueSchema),
  /** Trechos do "Conteúdo original" não interpretados, para o aviso de pendente. */
  unparsed: z.array(z.string()),
});

/** Da Publication gravada para o detalhe: o transform fica aqui, fora do service. */
export const PublicationDetailFromDocumentSchema = PublicationSchema.transform(
  (doc) => ({
    id: doc._id.toHexString(),
    title: doc.title,
    coverUrl: doc.coverUrl,
    isPreSale: doc.isPreSale,
    pending: doc.pending,
    releaseDate: doc.releaseDate,
    pages: doc.pages,
    binding: doc.binding,
    authors: doc.authors,
    editorial: doc.editorial,
    publisherCollection: doc.publisherCollection && {
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    },
    sourceUrl: doc.source.url,
    variants: doc.variants.map(({ sku, coverUrl }) => ({ sku, coverUrl })),
    contents: doc.contents.map((ref) =>
      PublicationIssueFromRefSchema.parse(ref),
    ),
    unparsed: doc.originalContent.unparsed,
  }),
).pipe(PublicationDetailSchema);

export type PublicationDetail = z.output<typeof PublicationDetailSchema>;
