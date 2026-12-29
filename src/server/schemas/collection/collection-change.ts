import { z } from "zod";

/**
 * O que uma escrita na Collection mudou, pelos ids dos itens. É também o
 * que o desfazer recebe para reverter a escrita.
 */
export const CollectionChangeSchema = z.object({
  /** Os itens da Collection que entraram (ou voltaram). */
  added: z.array(z.string()),
  /** Os itens da Collection que saíram. */
  removed: z.array(z.string()),
  /** Os desejos que saíram por causa da escrita. */
  removedWishes: z.array(z.string()),
});

export type CollectionChange = z.output<typeof CollectionChangeSchema>;
