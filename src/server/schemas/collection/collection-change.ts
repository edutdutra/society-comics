import { z } from "zod";
import { SuggestFollowSchema } from "@/server/schemas/follow/follow-collection";
import { ItemIdsSchema } from "@/server/schemas/personal-items/item-ids";

/**
 * O que uma escrita na Collection mudou, pelos ids dos itens. É também o
 * que o desfazer recebe para reverter a escrita.
 */
export const CollectionChangeSchema = z.object({
  /** Os itens da Collection que entraram (ou voltaram). */
  added: ItemIdsSchema,
  /** Os itens da Collection que saíram. */
  removed: ItemIdsSchema,
  /** Os desejos que saíram por causa da escrita. */
  removedWishes: ItemIdsSchema,
  /** A coleção que a marcação sugere acompanhar; o desfazer a ignora. */
  suggestFollow: SuggestFollowSchema.optional(),
});

export type CollectionChange = z.output<typeof CollectionChangeSchema>;
