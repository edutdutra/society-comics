import { z } from "zod";

/**
 * O corpo de `POST /api/wishlist`: a Publication e a capa que o User quer
 * (o SKU dela); com `null` ou sem a capa, qualquer capa.
 */
export const AddToWishlistSchema = z.object({
  publicationId: z.string().min(1).max(64),
  coverSku: z.string().min(1).max(64).nullable().default(null),
});

export type AddToWishlist = z.output<typeof AddToWishlistSchema>;
