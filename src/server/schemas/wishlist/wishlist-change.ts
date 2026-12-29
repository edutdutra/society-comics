import { z } from "zod";

/**
 * O que uma escrita na Wishlist mudou, pelos ids dos desejos. É também o
 * que o desfazer recebe para reverter a escrita.
 */
export const WishlistChangeSchema = z.object({
  /** Os desejos que entraram (ou voltaram). */
  added: z.array(z.string()),
  /** Os desejos que saíram. */
  removed: z.array(z.string()),
});

export type WishlistChange = z.output<typeof WishlistChangeSchema>;
