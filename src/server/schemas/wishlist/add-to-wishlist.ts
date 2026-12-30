import { z } from "zod";

/** O corpo de `POST /api/wishlist`: a Publication de que o User quer qualquer capa. */
export const AddToWishlistSchema = z.object({
  publicationId: z.string().min(1).max(64),
});

export type AddToWishlist = z.output<typeof AddToWishlistSchema>;
