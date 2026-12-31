import type { Db, Filter, ObjectId } from "mongodb";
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

  /**
   * Das Publications dadas, os ids (hex) das que têm alguma capa do usuário
   * que já chegou: um item sem `onOrder` (gravado antes do campo) conta
   * como chegado.
   */
  arrivedPublicationIdsAmong(
    userId: ObjectId,
    publicationIds: ObjectId[],
  ): Promise<Set<string>> {
    const arrived: Filter<CollectionItem> = { onOrder: { $ne: true } };
    return this.publicationIdsAmong(userId, publicationIds, arrived);
  }
}
