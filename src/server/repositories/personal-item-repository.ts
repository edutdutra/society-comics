import type { Filter, ObjectId } from "mongodb";
import { NotFoundError } from "@/server/errors";
import {
  BaseRepository,
  type DocumentChanges,
  type NewDocument,
} from "@/server/repositories/base-repository";
import type { BaseDocument } from "@/server/schemas/models/base-document";

/** O que um item de uma lista pessoal (Collection ou Wishlist) tem. */
export type PersonalItem = BaseDocument & {
  userId: ObjectId;
  publicationId: ObjectId;
  /** A capa; na Wishlist, `null` é "qualquer capa". */
  coverSku: string | null;
  /** Quando entrou, ou quando foi marcado de novo. */
  addedAt: Date;
};

/** Uma capa de uma Publication, como o item a identifica. */
export type CoverRef<T extends PersonalItem> = Pick<
  T,
  "userId" | "publicationId" | "coverSku"
>;

/**
 * O acesso comum às listas pessoais: um documento por capa, para sempre.
 * Tirar faz soft delete, e marcar de novo restaura o mesmo documento, com
 * `addedAt` novo (spec 0003).
 */
export abstract class PersonalItemRepository<
  T extends PersonalItem,
> extends BaseRepository<T> {
  async ensureIndexes() {
    await this.collection.createIndexes([
      // um único documento por capa, apagados incluídos: tirar e marcar de
      // novo reaproveitam o mesmo. O prefixo atende às leituras por
      // Publication e ao `$lookup` das listas.
      { key: { userId: 1, publicationId: 1, coverSku: 1 }, unique: true },
    ]);
  }

  /**
   * Marca a capa: cria o item ou restaura o apagado, com o `addedAt` dado.
   * `marked` é falso se ele já estava ativo.
   */
  async mark(
    cover: CoverRef<T>,
    addedAt: Date,
  ): Promise<{ item: T; marked: boolean }> {
    const filter = cover as Filter<T>;
    const existing = await this.findOne(filter, { withDeleted: true });
    if (existing && existing.deletedAt === null) {
      return { item: existing, marked: false };
    }
    if (existing) return this.restoreMarked(existing._id, addedAt);
    try {
      const doc = { ...cover, addedAt } as NewDocument<T>;
      return { item: await this.create(doc), marked: true };
    } catch (error) {
      if (!BaseRepository.isDuplicateKey(error)) throw error;
      // outra escrita marcou a mesma capa ao mesmo tempo
      const created = await this.findOne(filter);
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
  ): Promise<{ item: T; marked: boolean }> {
    try {
      const changes = { addedAt } as DocumentChanges<T>;
      return { item: await this.restore(id, changes), marked: true };
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error;
      const restored = await this.findById(id);
      if (!restored) throw error;
      return { item: restored, marked: false };
    }
  }

  /**
   * Os itens ativos do usuário numa Publication: todas as capas, ou só a
   * dada (na Wishlist, `null` é o "qualquer capa").
   */
  async activeOf(
    userId: ObjectId,
    publicationId: ObjectId,
    coverSku?: T["coverSku"],
  ): Promise<T[]> {
    const filter: Partial<CoverRef<PersonalItem>> = { userId, publicationId };
    if (coverSku !== undefined) filter.coverSku = coverSku;
    return this.find(filter as Filter<T>);
  }

  /** As Publications da lista do usuário. */
  async publicationIdsOf(userId: ObjectId): Promise<ObjectId[]> {
    const filter = { userId } as Filter<T>;
    return (await this.distinct("publicationId", filter)) as ObjectId[];
  }

  /** Das Publications dadas, os ids (hex) das que estão na lista do usuário. */
  async publicationIdsAmong(
    userId: ObjectId,
    publicationIds: ObjectId[],
  ): Promise<Set<string>> {
    if (publicationIds.length === 0) return new Set();
    const filter = {
      userId,
      publicationId: { $in: publicationIds },
    } as Filter<T>;
    const ids = (await this.distinct("publicationId", filter)) as ObjectId[];
    return new Set(ids.map((id) => id.toHexString()));
  }
}
