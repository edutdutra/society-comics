import { ObjectId } from "mongodb";
import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/**
 * Um item da Wishlist (ver GLOSSARY.md): um desejo do User, por uma capa
 * ou por qualquer uma. Não copia nada da Publication: as listas leem por
 * ela (ADR 0006).
 */
export const WishlistItemSchema = BaseDocumentSchema.extend({
  userId: z.instanceof(ObjectId),
  publicationId: z.instanceof(ObjectId),
  /**
   * A capa desejada, pelo SKU, como em `CollectionItem`; `null` é
   * "qualquer capa".
   */
  coverSku: z.string().min(1).nullable(),
  /** Quando entrou, ou quando foi querido de novo. */
  addedAt: z.date(),
});

export type WishlistItem = z.infer<typeof WishlistItemSchema>;
