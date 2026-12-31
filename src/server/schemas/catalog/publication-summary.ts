import { z } from "zod";
import {
  PublicationIssueFromRefSchema,
  PublicationIssueSchema,
} from "@/server/schemas/catalog/publication-issue";
import {
  type Publication,
  PublicationSchema,
} from "@/server/schemas/models/publication";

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
  /** A Issue pela qual a Publication casou com a busca: a linha "Contém". */
  matchedIssue: PublicationIssueSchema.nullable(),
  /**
   * Numa lista pessoal, a capa do item (e `coverUrl` é a imagem dela); no
   * Catalog e no desejo "qualquer capa", `null`. A mesma Publication pode aparecer com duas capas: a
   * chave do cartão é o `id` mais o `coverSku`.
   */
  coverSku: z.string().nullable(),
  /** Se quem vê tem alguma capa da Publication na Collection. */
  owned: z.boolean(),
  /**
   * Se as capas que quem vê tem estão todas a caminho (On Order). Em
   * "Minha coleção", o estado da capa do cartão.
   */
  onOrder: z.boolean(),
  /** Se quem vê quer alguma capa da Publication (ou qualquer uma) na Wishlist. */
  wanted: z.boolean(),
});

/**
 * Da Publication gravada para o item da lista: o transform fica aqui, fora
 * do service. Lê só os campos que usa, para um campo que a lista não mostra
 * não derrubar a página. `matchedIssue`, `listItem`, `owned` e `wanted` não
 * são do documento: a busca calcula o primeiro quando o texto nomeia uma
 * Issue e junta o segundo, o item, numa lista pessoal; o service acrescenta
 * os dois últimos a partir das listas de quem vê.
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
  .extend({
    matchedIssue: PublicationIssueFromRefSchema.optional(),
    /**
     * O item da lista pessoal; na Wishlist, `coverSku` nulo é "qualquer
     * capa". Só o da Collection tem `onOrder` (e nem todo: os gravados
     * antes do campo não o têm, e já chegaram).
     */
    listItem: z
      .object({
        coverSku: z.string().nullable(),
        onOrder: z.boolean().optional(),
      })
      .optional(),
    owned: z.boolean(),
    onOrder: z.boolean(),
    wanted: z.boolean(),
  })
  .transform((doc) => ({
    id: doc._id.toHexString(),
    title: doc.title,
    coverUrl: coverUrlOf(doc, doc.listItem?.coverSku),
    isPreSale: doc.isPreSale,
    pending: doc.pending,
    coverCount: 1 + doc.variants.length,
    publisherCollection: doc.publisherCollection && {
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    },
    matchedIssue: doc.matchedIssue ?? null,
    coverSku: doc.listItem?.coverSku ?? null,
    owned: doc.owned,
    // em "Minha coleção", o da capa do cartão; um item sem o campo já chegou,
    // e aí a Publication também não está toda a caminho
    onOrder: doc.listItem?.onOrder ?? doc.onOrder,
    wanted: doc.wanted,
  }))
  .pipe(PublicationSummarySchema);

/**
 * A imagem da capa: a da variante com o SKU dado ou, sem ele (no Catalog e
 * no "qualquer capa") ou se a variante não existe mais, a principal.
 */
function coverUrlOf(
  doc: Pick<Publication, "coverUrl" | "variants">,
  coverSku: string | null | undefined,
): string | null {
  const variant = doc.variants.find((v) => v.sku === coverSku);
  if (variant) return variant.coverUrl;
  return doc.coverUrl;
}

export type PublicationSummary = z.output<typeof PublicationSummarySchema>;
