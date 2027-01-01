import { z } from "zod";
import {
  PublicationIssueFromRefSchema,
  PublicationIssueSchema,
} from "@/server/schemas/catalog/publication-issue";
import {
  OriginalContentSchema,
  PublicationSchema,
  PublicationSourceSchema,
} from "@/server/schemas/models/publication";

/**
 * O Publisher de cada fonte: a loja de uma editora só vende o que ela
 * lança. Uma fonte que venda várias editoras pede o Publisher gravado na
 * Publication.
 */
const PUBLISHER_BY_SOURCE: Record<string, string> = { panini: "Panini" };

/**
 * Tudo o que a página da Publication mostra. Um dado ausente vem `null`.
 * Preço, ISBN, lançamento, páginas, encadernação e o endereço na loja não
 * saem: não aparecem na tela.
 */
export const PublicationDetailSchema = z.object({
  id: z.string(),
  title: z.string(),
  coverUrl: z.string().nullable(),
  isPreSale: z.boolean(),
  pending: z.boolean(),
  authors: z.array(z.string()),
  /** Publisher: a editora que lançou a Publication no Brasil (ver GLOSSARY.md). */
  publisher: z.string().nullable(),
  /** Original Publisher: a editora da obra original (ver GLOSSARY.md). */
  originalPublisher: z.string().nullable(),
  publisherCollection: z
    .object({
      code: z.string(),
      name: z.string(),
      number: z.string().nullable(),
    })
    .nullable(),
  variants: z.array(
    z.object({ sku: z.string(), coverUrl: z.string().nullable() }),
  ),
  /** Na ordem da Publication. */
  contents: z.array(PublicationIssueSchema),
  /** Trechos do "Conteúdo original" não interpretados, para o aviso de pendente. */
  unparsed: z.array(z.string()),
  /**
   * Se o Backfill tem o que completar: algum campo que a fonte deixou de
   * entregar, ou uma Variant sem capa. A página o oferece.
   */
  backfillable: z.boolean(),
  /** O SKU da capa principal, para o "Tenho" ao lado do título. */
  mainCoverSku: z.string(),
  /** Os SKUs das capas (principal ou variantes) que quem vê tem. */
  ownedCovers: z.array(z.string()),
  /** Dessas, as que estão a caminho (On Order). */
  onOrderCovers: z.array(z.string()),
  /** Os SKUs das capas específicas que quem vê quer. */
  wantedCovers: z.array(z.string()),
  /** Se quem vê quer qualquer capa da Publication. */
  wantsAnyCover: z.boolean(),
  /** Se quem vê acompanha a Publisher Collection da Publication. */
  followed: z.boolean(),
});

/**
 * Da Publication gravada para o detalhe: o transform fica aqui, fora do
 * service. Lê só os campos que usa, para um campo que a página não mostra
 * não a derrubar.
 */
export const PublicationDetailFromDocumentSchema = PublicationSchema.pick({
  _id: true,
  title: true,
  coverUrl: true,
  isPreSale: true,
  pending: true,
  authors: true,
  editorial: true,
  publisherCollection: true,
  variants: true,
  contents: true,
})
  .extend({
    // um documento gravado antes do campo existir não o tem
    missingFields: PublicationSchema.shape.missingFields.default([]),
    source: PublicationSourceSchema.pick({ name: true, sku: true }),
    originalContent: OriginalContentSchema.pick({ unparsed: true }),
    /**
     * Não são do documento: o service junta as capas que quem vê tem e
     * quer, e se ele acompanha a coleção.
     */
    ownedCovers: z.array(z.string()),
    onOrderCovers: z.array(z.string()),
    wantedCovers: z.array(z.string()),
    wantsAnyCover: z.boolean(),
    followed: z.boolean(),
  })
  .transform((doc) => ({
    id: doc._id.toHexString(),
    title: doc.title,
    coverUrl: doc.coverUrl,
    isPreSale: doc.isPreSale,
    pending: doc.pending,
    authors: doc.authors,
    publisher: PUBLISHER_BY_SOURCE[doc.source.name] ?? null,
    originalPublisher: doc.editorial,
    publisherCollection: doc.publisherCollection && {
      code: doc.publisherCollection.code,
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    },
    variants: doc.variants.map(({ sku, coverUrl }) => ({ sku, coverUrl })),
    contents: doc.contents.map((ref) =>
      PublicationIssueFromRefSchema.parse(ref),
    ),
    unparsed: doc.originalContent.unparsed,
    backfillable:
      doc.missingFields.length > 0 ||
      doc.variants.some((variant) => variant.coverUrl === null),
    mainCoverSku: doc.source.sku,
    ownedCovers: doc.ownedCovers,
    onOrderCovers: doc.onOrderCovers,
    wantedCovers: doc.wantedCovers,
    wantsAnyCover: doc.wantsAnyCover,
    followed: doc.followed,
  }))
  .pipe(PublicationDetailSchema);

export type PublicationDetail = z.output<typeof PublicationDetailSchema>;
