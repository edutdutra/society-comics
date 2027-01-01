import type { Db, ObjectId } from "mongodb";
import { NotFoundError } from "@/server/errors";
import { BaseRepository } from "@/server/repositories/base-repository";
import {
  type FollowedCollection,
  FollowedCollectionSchema,
} from "@/server/schemas/models/followed-collection";

/**
 * As Publisher Collections que cada User acompanha: um documento por User
 * e coleção, para sempre. Deixar de acompanhar faz soft delete, e
 * acompanhar de novo restaura o mesmo documento (spec 0005).
 */
export class FollowedCollectionRepository extends BaseRepository<FollowedCollection> {
  constructor(db: Db) {
    super(db, "followed_collections", FollowedCollectionSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      // um único documento por User e coleção, apagados incluídos
      { key: { userId: 1, code: 1 }, unique: true },
      // quem acompanha a coleção de uma Publication nova, no importador
      { key: { code: 1 } },
    ]);
  }

  /** Se o User acompanha a coleção. */
  async isFollowing(userId: ObjectId, code: string): Promise<boolean> {
    return (await this.findOne({ userId, code })) !== null;
  }

  /**
   * Passa a acompanhar: cria o documento ou restaura o apagado, com o nome
   * e o `followedAt` dados. Devolve falso, sem mudar nada, se o User já
   * acompanhava (inclusive por outra escrita ao mesmo tempo).
   */
  async follow(
    userId: ObjectId,
    code: string,
    name: string,
    followedAt: Date,
  ): Promise<boolean> {
    const existing = await this.findOne(
      { userId, code },
      { withDeleted: true },
    );
    if (existing?.deletedAt === null) return false;
    try {
      if (existing) {
        await this.restore(existing._id, { name, followedAt });
      } else {
        await this.create({ userId, code, name, followedAt });
      }
      return true;
    } catch (error) {
      // outra escrita passou a acompanhar ao mesmo tempo
      if (error instanceof NotFoundError) return false;
      if (BaseRepository.isDuplicateKey(error)) return false;
      throw error;
    }
  }

  /** Os códigos das coleções que o User acompanha. */
  async codesFollowedBy(userId: ObjectId): Promise<string[]> {
    return (await this.distinct("code", { userId })) as string[];
  }

  /** Quem acompanha cada uma das coleções (um documento por User e coleção). */
  async followersOf(codes: string[]): Promise<FollowedCollection[]> {
    if (codes.length === 0) return [];
    return this.find({ code: { $in: codes } });
  }

  /** Deixa de acompanhar (soft delete). Não acompanhar já é o resultado: não dá erro. */
  async unfollow(userId: ObjectId, code: string): Promise<void> {
    const now = new Date();
    await this.collection.updateOne(
      { userId, code, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
    );
  }
}
