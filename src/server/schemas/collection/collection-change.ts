import { z } from "zod";

/**
 * Ids de uma mudança: uma escrita mexe nas capas de uma Publication só,
 * então o limite só barra uma entrada absurda no desfazer.
 */
const ItemIdsSchema = z.array(z.string()).max(100);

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
});

export type CollectionChange = z.output<typeof CollectionChangeSchema>;
