import { ObjectId } from "mongodb";
import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/**
 * Um item da Collection (ver GLOSSARY.md): uma capa que o User tem. Não
 * copia nada da Publication: as listas leem por ela (ADR 0006).
 */
export const CollectionItemSchema = BaseDocumentSchema.extend({
  userId: z.instanceof(ObjectId),
  publicationId: z.instanceof(ObjectId),
  /**
   * A capa, pelo SKU: o `source.sku` da Publication para a principal, ou o
   * de uma das `variants`. O SKU não muda quando a capa principal assume a
   * Publication, então o item segue a mesma capa física.
   */
  coverSku: z.string().min(1),
  /** Quando entrou, ou quando foi marcado de novo: a ordem "adicionadas por último". */
  addedAt: z.date(),
  /**
   * Se a capa foi comprada e ainda não chegou (On Order, "A caminho"). Um
   * item gravado antes do campo existir não o tem e conta como `false`:
   * toda consulta separa os a caminho por `onOrder: true`.
   */
  onOrder: z.boolean().default(false),
});

export type CollectionItem = z.infer<typeof CollectionItemSchema>;
