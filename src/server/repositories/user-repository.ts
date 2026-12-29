import type { Db } from "mongodb";
import { BaseRepository } from "@/server/repositories/base-repository";
import { type User, UserSchema } from "@/server/schemas/models/user";

export class UserRepository extends BaseRepository<User> {
  constructor(db: Db) {
    super(db, "users", UserSchema);
  }

  async ensureIndexes() {
    // há um só dono: duas primeiras chamadas ao mesmo tempo não criam dois
    await this.collection.createIndexes([
      {
        key: { isOwner: 1 },
        unique: true,
        partialFilterExpression: { isOwner: true },
      },
    ]);
  }

  /**
   * O dono do app, criado na primeira vez que alguém precisa dele. Um dono
   * apagado volta: o índice único ainda o conta, e criar outro falharia.
   */
  async owner(): Promise<User> {
    const found = await this.findOne({ isOwner: true }, { withDeleted: true });
    if (found?.deletedAt) return this.restore(found._id);
    if (found) return found;
    try {
      return await this.create({ isOwner: true, name: null });
    } catch (error) {
      if (!BaseRepository.isDuplicateKey(error)) throw error;
      // outra chamada criou ao mesmo tempo
      const created = await this.findOne({ isOwner: true });
      if (!created) throw error;
      return created;
    }
  }
}
