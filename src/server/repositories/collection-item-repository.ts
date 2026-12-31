import type { Db, Filter, ObjectId } from "mongodb";
import {
  type CoverRef,
  PersonalItemRepository,
} from "@/server/repositories/personal-item-repository";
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
   * Põe o item ativo da capa no estado dado e devolve o estado de antes
   * (`false` para um item gravado antes do campo existir), numa escrita só:
   * duas trocas ao mesmo tempo não leem o mesmo anterior. `null`, sem mudar
   * nada, se a capa não está ativa.
   */
  async setOnOrder(
    cover: CoverRef<CollectionItem>,
    onOrder: boolean,
  ): Promise<boolean | null> {
    const before = await this.collection.findOneAndUpdate(
      { ...cover, deletedAt: null } as Filter<CollectionItem>,
      { $set: { onOrder, updatedAt: new Date() } },
      { returnDocument: "before" },
    );
    if (!before) return null;
    // o schema dá `false` ao item gravado antes do campo
    return this.schema.parse(before).onOrder;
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
