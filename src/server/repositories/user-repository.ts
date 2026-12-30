import type { Db } from "mongodb";
import { validate } from "@/server/errors";
import {
  BaseRepository,
  type DocumentChanges,
  type NewDocument,
} from "@/server/repositories/base-repository";
import { type User, UserSchema } from "@/server/schemas/models/user";

export type NewUser = NewDocument<User>;

/** Os campos do acesso, que o dono gravado antes do login não tem. */
type AccessFields = Pick<
  User,
  "email" | "status" | "role" | "googleId" | "avatarUrl" | "lastAttemptAt"
>;

/** O que o dono provisório recebe ao ser adotado pelo e-mail de um Admin. */
const AdoptionSchema = UserSchema.pick({
  email: true,
  status: true,
  role: true,
  googleId: true,
  avatarUrl: true,
  lastAttemptAt: true,
});

export class UserRepository extends BaseRepository<User> {
  constructor(db: Db) {
    super(db, "users", UserSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      // há um só dono: duas primeiras chamadas ao mesmo tempo não criam dois
      {
        key: { isOwner: 1 },
        unique: true,
        partialFilterExpression: { isOwner: true },
      },
      // um documento por e-mail, contando os apagados; o dono ainda não
      // adotado não tem e-mail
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
  }

  /** O acesso do dono provisório, quando não foi adotado: Admin ativo, sem e-mail. */
  private static readonly OWNER_ACCESS: AccessFields = {
    email: null,
    status: "active",
    role: "admin",
    googleId: null,
    avatarUrl: null,
    lastAttemptAt: null,
  };

  /**
   * Os campos do acesso que o documento não tem, com o valor do dono
   * provisório: o dono gravado antes do login não tem nenhum deles.
   */
  private static missingAccessFields(user: User): DocumentChanges<User> {
    const stored = user as Partial<User>;
    const access = UserRepository.OWNER_ACCESS;
    const keys = Object.keys(access) as (keyof AccessFields)[];
    return Object.fromEntries(
      keys
        .filter((key) => stored[key] === undefined)
        .map((key) => [key, access[key]]),
    );
  }

  /** O documento do e-mail (já em minúsculas), inclusive apagado. */
  findByEmail(email: string): Promise<User | null> {
    return this.findOne({ email }, { withDeleted: true });
  }

  /**
   * Cria o documento; se outra escrita criou o mesmo e-mail ao mesmo
   * tempo (o índice único recusa), devolve `null`.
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
   * Dá ao dono provisório ainda sem e-mail o e-mail de um Admin convidado,
   * numa só escrita: duas adoções ao mesmo tempo não pegam o mesmo dono.
   * Restaura o dono apagado e, sem dono, cria-o já com o e-mail. Devolve
   * `null` se o dono já tem e-mail (ou se o e-mail já é de outro
   * documento); `created` diz se o dono acabou de ser criado.
   *
   * PROVISÓRIO até o login (issue #73), como o próprio dono.
   */
  async adoptOwner(
    email: string,
  ): Promise<{ user: User; created: boolean } | null> {
    const now = new Date();
    const adoption = validate(AdoptionSchema, {
      email,
      status: "invited",
      role: "admin",
      googleId: null,
      avatarUrl: null,
      lastAttemptAt: null,
    });
    try {
      const result = await this.collection.findOneAndUpdate(
        { isOwner: true, email: null },
        {
          $set: { ...adoption, deletedAt: null, updatedAt: now },
          $setOnInsert: { name: null, createdAt: now },
        },
        { upsert: true, returnDocument: "after", includeResultMetadata: true },
      );
      if (!result.value) return null;
      const created = result.lastErrorObject?.updatedExisting === false;
      return { user: result.value as User, created };
    } catch (error) {
      // o dono já tem e-mail (criar outro bate no índice de `isOwner`), ou
      // o e-mail já é de outro documento
      if (BaseRepository.isDuplicateKey(error)) return null;
      throw error;
    }
  }

  /**
   * O dono do app, criado na primeira vez que alguém precisa dele. Um dono
   * apagado volta: o índice único ainda o conta, e criar outro falharia.
   * Um dono gravado antes do login ganha os campos do acesso que faltam.
   *
   * PROVISÓRIO até o login (issue #73): é o User de todas as leituras e
   * escritas pessoais. Ele entra como Admin ativo, sem e-mail.
   */
  async owner(): Promise<User> {
    const found = await this.findOne({ isOwner: true }, { withDeleted: true });
    if (found) {
      const missing = UserRepository.missingAccessFields(found);
      if (found.deletedAt) return this.restore(found._id, missing);
      if (Object.keys(missing).length > 0) {
        return this.update(found._id, missing);
      }
      return found;
    }
    const created = await this.createUnlessDuplicate({
      isOwner: true,
      ...UserRepository.OWNER_ACCESS,
      name: null,
    });
    if (created) return created;
    // outra chamada criou ao mesmo tempo
    const winner = await this.findOne({ isOwner: true });
    if (!winner) throw new Error("Owner vanished right after being created");
    return winner;
  }
}
