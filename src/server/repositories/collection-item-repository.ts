import type { Db, ObjectId } from "mongodb";
import { NotFoundError } from "@/server/errors";
import { BaseRepository } from "@/server/repositories/base-repository";
import {
  type CollectionItem,
  CollectionItemSchema,
} from "@/server/schemas/models/collection-item";

/** Uma capa de uma Publication, como o item a identifica. */
type CoverRef = { userId: ObjectId; publicationId: ObjectId; coverSku: string };

export class CollectionItemRepository extends BaseRepository<CollectionItem> {
  /** O nome da coleção no Mongo: as listas pessoais a leem por `$lookup` (ADR 0006). */
  static readonly COLLECTION = "collection_items";

  constructor(db: Db) {
    super(db, CollectionItemRepository.COLLECTION, CollectionItemSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      // um único documento por capa, apagados incluídos: tirar e marcar de
      // novo reaproveitam o mesmo. O prefixo atende às leituras por Publication.
      { key: { userId: 1, publicationId: 1, coverSku: 1 }, unique: true },
    ]);
  }

  /**
   * Marca a capa como do usuário: cria o item ou restaura o apagado, com o
   * `addedAt` dado. `marked` é falso se ele já estava ativo.
   */
  async mark(
    cover: CoverRef,
    addedAt: Date,
  ): Promise<{ item: CollectionItem; marked: boolean }> {
    const existing = await this.findOne(cover, { withDeleted: true });
    if (existing && existing.deletedAt === null) {
      return { item: existing, marked: false };
    }
    if (existing) return this.restoreMarked(existing._id, addedAt);
    try {
      return { item: await this.create({ ...cover, addedAt }), marked: true };
    } catch (error) {
      if (!BaseRepository.isDuplicateKey(error)) throw error;
      // outra escrita marcou a mesma capa ao mesmo tempo
      const created = await this.findOne(cover);
      if (!created) throw error;
      return { item: created, marked: false };
    }
  }

  /**
   * Restaura o item tirado. Se outra escrita o restaurou ao mesmo tempo, ele
   * já está ativo: conta como já marcado.
   */
  private async restoreMarked(
    id: ObjectId,
    addedAt: Date,
  ): Promise<{ item: CollectionItem; marked: boolean }> {
    try {
      return { item: await this.restore(id, { addedAt }), marked: true };
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      const restored = await this.findById(id);
      if (!restored) throw error;
      return { item: restored, marked: false };
    }
  }

  /** Os itens ativos do usuário numa Publication: todas as capas, ou só uma. */
  async activeOf(
    userId: ObjectId,
    publicationId: ObjectId,
    coverSku?: string,
  ): Promise<CollectionItem[]> {
    const filter: Partial<CoverRef> = { userId, publicationId };
    if (coverSku !== undefined) filter.coverSku = coverSku;
    return this.find(filter);
  }

  /** As Publications das quais o usuário tem alguma capa. */
  async publicationIdsOf(userId: ObjectId): Promise<ObjectId[]> {
    return (await this.distinct("publicationId", { userId })) as ObjectId[];
  }

  /** Das Publications dadas, os ids (hex) das que o usuário tem alguma capa. */
  async ownedPublicationIds(
    userId: ObjectId,
    publicationIds: ObjectId[],
  ): Promise<Set<string>> {
    if (publicationIds.length === 0) return new Set();
    const ids: ObjectId[] = await this.collection.distinct("publicationId", {
      userId,
      publicationId: { $in: publicationIds },
      deletedAt: null,
    });
    return new Set(ids.map((id) => id.toHexString()));
  }
}
