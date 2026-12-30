import type { Db } from "mongodb";
import { PersonalItemRepository } from "@/server/repositories/personal-item-repository";
import {
  type WishlistItem,
  WishlistItemSchema,
} from "@/server/schemas/models/wishlist-item";

/** Os itens da Wishlist: um por desejo, por capa ou "qualquer capa" (`coverSku` nulo). */
export class WishlistItemRepository extends PersonalItemRepository<WishlistItem> {
  /** O nome da coleção no Mongo: a Lista de desejos a lê por `$lookup` (ADR 0006). */
  static readonly COLLECTION = "wishlist_items";

  constructor(db: Db) {
    super(db, WishlistItemRepository.COLLECTION, WishlistItemSchema);
  }
}
