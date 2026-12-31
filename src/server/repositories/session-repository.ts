import type { Db, ObjectId } from "mongodb";
import { BaseRepository } from "@/server/repositories/base-repository";
import { type Session, SessionSchema } from "@/server/schemas/models/session";

/** As sessões dos Users. */
export class SessionRepository extends BaseRepository<Session> {
  constructor(db: Db) {
    super(db, "sessions", SessionSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      { key: { tokenHash: 1 }, unique: true },
      // o Mongo apaga de vez a sessão vencida
      { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
    ]);
  }

  /** A sessão ativa (não encerrada) do hash do token, vencida ou não. */
  findByTokenHash(tokenHash: string): Promise<Session | null> {
    return this.findOne({ tokenHash });
  }

  /** Encerra (soft delete) todas as sessões abertas do User. */
  async endAllOf(userId: ObjectId): Promise<void> {
    const now = new Date();
    await this.collection.updateMany(
      { userId, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
    );
  }
}
