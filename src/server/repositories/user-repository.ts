import { type Db, MongoServerError, type ObjectId } from "mongodb";
import { validate } from "@/server/errors";
import {
  BaseRepository,
  type DocumentChanges,
  type NewDocument,
} from "@/server/repositories/base-repository";
import {
  type User,
  UserSchema,
  type UserStatus,
} from "@/server/schemas/models/user";

export type NewUser = NewDocument<User>;

export class UserRepository extends BaseRepository<User> {
  constructor(db: Db) {
    super(db, "users", UserSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      // um documento por e-mail, contando os apagados
      {
        key: { email: 1 },
        unique: true,
        partialFilterExpression: { email: { $type: "string" } },
      },
      {
        key: { googleId: 1 },
        unique: true,
        partialFilterExpression: { googleId: { $type: "string" } },
      },
    ]);
    await this.dropProvisionalOwner();
  }

  /** O documento do e-mail (já em minúsculas), inclusive apagado. */
  findByEmail(email: string): Promise<User | null> {
    return this.findOne({ email }, { withDeleted: true });
  }

  /** O documento da conta Google, inclusive apagado. */
  findByGoogleId(googleId: string): Promise<User | null> {
    return this.findOne({ googleId }, { withDeleted: true });
  }

  /**
   * Cria o documento; se outra escrita criou o mesmo e-mail (ou a mesma
   * conta Google) ao mesmo tempo, e o índice único recusa, devolve `null`.
   */
  async createUnlessDuplicate(doc: NewUser): Promise<User | null> {
    try {
      return await this.create(doc);
    } catch (error) {
      if (BaseRepository.isDuplicateKey(error)) return null;
      throw error;
    }
  }

  /**
   * Aplica `changes` só se o documento, não apagado, ainda está no `status`
   * lido; senão devolve `null`. Para quem decide a mudança pelo status, sem
   * desfazer outra escrita que o mudou nesse meio-tempo.
   */
  async updateIfStatus(
    id: ObjectId,
    status: UserStatus,
    changes: DocumentChanges<User>,
  ): Promise<User | null> {
    const valid = validate(UserSchema.partial(), changes);
    return this.collection.findOneAndUpdate(
      { _id: id, status, deletedAt: null },
      { $set: { ...valid, updatedAt: new Date() } },
      { returnDocument: "after" },
    );
  }

  /**
   * Apaga (soft delete) só se o documento, não apagado, ainda está no
   * `status` lido; senão devolve `null`.
   */
  async softDeleteIfStatus(
    id: ObjectId,
    status: UserStatus,
  ): Promise<User | null> {
    const now = new Date();
    return this.collection.findOneAndUpdate(
      { _id: id, status, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now } },
      { returnDocument: "after" },
    );
  }

  /**
   * Tira o que sobrou do dono provisório de antes do login (#66): o campo
   * `isOwner` e o índice dele. Idempotente.
   */
  private async dropProvisionalOwner() {
    try {
      await this.collection.dropIndex("isOwner_1");
    } catch (error) {
      // já saiu (ou outra subida o tirou ao mesmo tempo)
      const indexNotFound = 27;
      if (
        !(error instanceof MongoServerError && error.code === indexNotFound)
      ) {
        throw error;
      }
    }
    await this.collection.updateMany(
      { isOwner: { $exists: true } },
      { $unset: { isOwner: "" } },
    );
  }
}
