import type { Db } from "mongodb";
import { PersonalItemRepository } from "@/server/repositories/personal-item-repository";
import {
  type CollectionItem,
  CollectionItemSchema,
} from "@/server/schemas/models/collection-item";

/** Os itens da Collection: um por capa que o User tem. */
export class CollectionItemRepository extends PersonalItemRepository<CollectionItem> {
  /** O nome da coleção no Mongo: as listas pessoais a leem por `$lookup` (ADR 0006). */
  static readonly COLLECTION = "collection_items";

  constructor(db: Db) {
    super(db, CollectionItemRepository.COLLECTION, CollectionItemSchema);
  }
}
