import { z } from "zod";

/**
 * Os ids dos itens de uma mudança numa lista pessoal (Collection ou
 * Wishlist). Uma escrita mexe nas capas de uma Publication só, então o
 * limite só barra uma entrada absurda no desfazer.
 */
export const ItemIdsSchema = z.array(z.string()).max(100);
