import { ConflictError, NotFoundError, validate } from "@/server/errors";
import type { UserRepository } from "@/server/repositories/user-repository";
import type { User, UserStatus } from "@/server/schemas/models/user";
import {
  type GrantAdminInput,
  GrantAdminInputSchema,
  type GrantAdminOutcome,
  type GrantAdminResult,
  GrantAdminResultFromDocumentSchema,
} from "@/server/schemas/user/grant-admin";
import {
  type SignInIdentity,
  SignInIdentitySchema,
  type SignInResult,
  SignInResultSchema,
} from "@/server/schemas/user/sign-in";

export type UserDeps = {
  users: UserRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/** Os Users do app e o acesso a ele (ver GLOSSARY.md e a spec 0004). */
export class UserService {
  /** Quantas vezes `signIn` tenta de novo quando outra entrada cria o mesmo pedido. */
  private static readonly MAX_SIGN_IN_ATTEMPTS = 3;

  constructor(private readonly deps: UserDeps) {}

  /**
   * Quem entrou com Google. Procura pela conta Google e depois pelo
   * e-mail, inclusive entre os apagados. Um Invite ou um User ativo, não
   * apagado, é concedido: vira `active` com a conta, o e-mail, o nome e a
   * foto atuais (quem muda o e-mail no Google continua o mesmo User).
   * Qualquer outro caso vira um Access Request (`requested`), restaurando
   * o documento apagado com o papel de antes. Um e-mail não verificado dá
   * `validation_failed`.
   *
   * Um e-mail já ligado a outra conta Google não é entregue a esta
   * (`record_conflict`): seria o caso de um e-mail de empresa repassado a
   * outra pessoa, que entraria com a Collection de quem saiu.
   */
  async signIn(input: SignInIdentity): Promise<SignInResult> {
    const identity = validate(SignInIdentitySchema, input);
    const { users } = this.deps;

    for (let attempt = 1; ; attempt++) {
      const byGoogle = await users.findByGoogleId(identity.googleId);
      const found = byGoogle ?? (await users.findByEmail(identity.email));
      if (!byGoogle && found?.googleId) {
        throw new ConflictError(
          "record_conflict",
          `${identity.email} is linked to another Google account`,
          { context: { userId: found._id.toHexString() } },
        );
      }
      const profile = {
        googleId: identity.googleId,
        email: await this.emailFor(identity.email, found),
        name: identity.name,
        avatarUrl: identity.avatarUrl,
      };

      try {
        const result = await this.saveSignIn(profile, found);
        if (result) return result;
      } catch (error) {
        // outra escrita apagou ou restaurou o documento entre a leitura e
        // aqui: lê de novo
        if (!(error instanceof NotFoundError)) throw error;
      }
      // outra entrada criou o mesmo pedido ao mesmo tempo: segue com ele
      if (attempt >= UserService.MAX_SIGN_IN_ATTEMPTS) {
        throw new Error(`Sign-in for ${identity.email} kept colliding`);
      }
    }
  }

  /**
   * Grava a entrada no documento achado (ou num pedido novo). Devolve
   * `null` se outra entrada criou o mesmo pedido ao mesmo tempo.
   */
  private async saveSignIn(
    profile: Pick<User, "googleId" | "email" | "name" | "avatarUrl">,
    found: User | null,
  ): Promise<SignInResult | null> {
    const { users } = this.deps;
    if (found && UserService.hasGrant(found)) {
      const granted = await users.update(found._id, {
        ...profile,
        status: "active",
      });
      return SignInResultSchema.parse({
        result: "granted",
        userId: granted._id.toHexString(),
      });
    }

    const request = {
      ...profile,
      status: "requested",
      lastAttemptAt: this.now(),
    } as const;
    let saved: User | null;
    if (found?.deletedAt) saved = await users.restore(found._id, request);
    else if (found) saved = await users.update(found._id, request);
    else
      saved = await users.createUnlessDuplicate({ ...request, role: "member" });
    if (!saved) return null;
    return SignInResultSchema.parse({
      result: "requested",
      email: saved.email,
    });
  }

  /**
   * O e-mail que o documento guarda depois de entrar: o atual da conta
   * Google, salvo se ele já é de outro documento (um Invite feito depois de
   * a pessoa trocar o e-mail); aí fica o antigo, e o índice único não
   * recusa a entrada.
   */
  private async emailFor(email: string, found: User | null): Promise<string> {
    if (!found || found.email === email) return email;
    const owner = await this.deps.users.findByEmail(email);
    if (owner && !owner._id.equals(found._id)) return found.email;
    return email;
  }

  /**
   * O comando do primeiro Admin, que também serve de socorro se o app
   * ficar sem Admin que consiga entrar. O e-mail vira Admin: se já tem
   * documento, inclusive apagado, ele volta e vira Admin; senão, entra um
   * Admin novo, convidado.
   *
   * Nunca deixa dois documentos para o mesmo e-mail: se outra chamada criou
   * o mesmo e-mail ao mesmo tempo, segue com o documento dela.
   */
  async grantAdmin(input: GrantAdminInput): Promise<GrantAdminResult> {
    const { email } = validate(GrantAdminInputSchema, input);
    const { users } = this.deps;

    const existing = await users.findByEmail(email);
    if (existing) return this.makeAdmin(existing);

    const created = await users.createUnlessDuplicate({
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

  /** Se o documento dá acesso: um Invite ou um User ativo, não apagado. */
  private static hasGrant(user: User): boolean {
    return user.deletedAt === null && user.status !== "requested";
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

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}
