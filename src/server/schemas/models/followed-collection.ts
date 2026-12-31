import { ObjectId } from "mongodb";
import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/**
 * Uma Followed Collection (ver GLOSSARY.md): uma Publisher Collection que o
 * User acompanha. Os números dela entram como desejos comuns na Wishlist
 * dele. Deixar de acompanhar faz soft delete, e acompanhar de novo restaura
 * o mesmo documento.
 */
export const FollowedCollectionSchema = BaseDocumentSchema.extend({
  userId: z.instanceof(ObjectId),
  /** O `publisherCollection.code` das Publications. */
  code: z.string().min(1),
  /**
   * O nome da coleção, copiado de uma Publication dela (ADR 0004). Não é
   * propagado: uma mudança de nome não está prevista (spec 0005).
   */
  name: z.string().min(1),
  /** Quando passou a acompanhar, ou a acompanhar de novo. */
  followedAt: z.date(),
});

export type FollowedCollection = z.infer<typeof FollowedCollectionSchema>;
