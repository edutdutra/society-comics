import { z } from "zod";
import { ItemIdsSchema } from "@/server/schemas/personal-items/item-ids";

/**
 * O que uma escrita na Wishlist mudou, pelos ids dos desejos. É também o
 * que o desfazer recebe para reverter a escrita.
 */
export const WishlistChangeSchema = z.object({
  /** Os desejos que entraram (ou voltaram). */
  added: ItemIdsSchema,
  /** Os desejos que saíram. */
  removed: ItemIdsSchema,
});

export type WishlistChange = z.output<typeof WishlistChangeSchema>;
