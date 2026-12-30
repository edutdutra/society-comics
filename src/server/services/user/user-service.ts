import type { ObjectId } from "mongodb";
import { validate } from "@/server/errors";
import type { UserRepository } from "@/server/repositories/user-repository";
import type { User, UserStatus } from "@/server/schemas/models/user";
import {
  type GrantAdminInput,
  GrantAdminInputSchema,
  type GrantAdminOutcome,
  type GrantAdminResult,
  GrantAdminResultFromDocumentSchema,
} from "@/server/schemas/user/grant-admin";

export type UserDeps = {
  users: UserRepository;
};

/** Os Users do app e o acesso a ele (ver GLOSSARY.md e a spec 0004). */
export class UserService {
  constructor(private readonly deps: UserDeps) {}

  /**
   * O id do dono do app, criado na primeira vez.
   *
   * PROVISÓRIO até o login (issue #73).
   */
  async ownerId(): Promise<ObjectId> {
    return (await this.deps.users.owner())._id;
  }

  /**
   * O comando do primeiro Admin, que também serve de socorro se o app
   * ficar sem Admin que consiga entrar. O e-mail vira Admin:
   * 1. se já tem documento, inclusive apagado, ele volta e vira Admin;
   * 2. senão, se o dono provisório ainda não tem e-mail, o e-mail fica com
   *    ele, e com a Collection e a Wishlist dele (sem dono, ele é criado
   *    com o e-mail);
   * 3. senão (o dono já é de outro e-mail), entra um Admin novo, convidado.
   *
   * Nunca deixa dois documentos para o mesmo e-mail: se outra chamada criou
   * o mesmo e-mail ao mesmo tempo, segue com o documento dela.
   */
  async grantAdmin(input: GrantAdminInput): Promise<GrantAdminResult> {
    const { email } = validate(GrantAdminInputSchema, input);
    const { users } = this.deps;

    const existing = await users.findByEmail(email);
    if (existing) return this.makeAdmin(existing);

    // o dono continua `isOwner` até o login: o app segue usando-o. Num
    // banco novo, o dono nasce aqui, já com o e-mail, para os dados que
    // forem marcados depois serem desse Admin
    const adopted = await users.adoptOwner(email);
    if (adopted) {
      let outcome: GrantAdminOutcome = "adopted";
      if (adopted.created) outcome = "created";
      return UserService.resultOf(adopted.user, outcome);
    }

    const created = await users.createUnlessDuplicate({
      isOwner: false,
      email,
      status: "invited",
      role: "admin",
      googleId: null,
      name: null,
      avatarUrl: null,
      lastAttemptAt: null,
    });
    if (created) return UserService.resultOf(created, "created");
    // outra chamada criou o e-mail ao mesmo tempo
    const winner = await users.findByEmail(email);
    if (!winner) throw new Error(`User ${email} vanished after being created`);
    return this.makeAdmin(winner);
  }

  /** Torna Admin um documento que já existe, restaurando-o se foi apagado. */
  private async makeAdmin(user: User): Promise<GrantAdminResult> {
    const { users } = this.deps;
    const changes = UserService.adminAccess(user);
    if (user.deletedAt) {
      return UserService.resultOf(
        await users.restore(user._id, changes),
        "restored",
      );
    }
    return UserService.resultOf(
      await users.update(user._id, changes),
      "granted",
    );
  }

  /**
   * Conceder o acesso como Admin: `active` se a conta Google já entrou
   * alguma vez (tem `googleId`), `invited` se ainda não.
   */
  private static adminAccess(user: User): {
    status: UserStatus;
    role: "admin";
  } {
    let status: UserStatus = "invited";
    if (user.googleId !== null) status = "active";
    return { status, role: "admin" };
  }

  private static resultOf(
    user: User,
    outcome: GrantAdminOutcome,
  ): GrantAdminResult {
    return GrantAdminResultFromDocumentSchema.parse({ ...user, outcome });
  }
}
