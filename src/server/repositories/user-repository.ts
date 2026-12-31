import { type Db, MongoServerError } from "mongodb";
import {
  BaseRepository,
  type NewDocument,
} from "@/server/repositories/base-repository";
import { type User, UserSchema } from "@/server/schemas/models/user";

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
