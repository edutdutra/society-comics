import { ObjectId } from "mongodb";
import { ConflictError, NotFoundError, validate } from "@/server/errors";
import type { SessionRepository } from "@/server/repositories/session-repository";
import type { UserRepository } from "@/server/repositories/user-repository";
import type { User, UserStatus } from "@/server/schemas/models/user";
import {
  type AccessRequestResult,
  AccessRequestResultSchema,
} from "@/server/schemas/user/access-request";
import {
  type GrantAdminInput,
  GrantAdminInputSchema,
  type GrantAdminOutcome,
  type GrantAdminResult,
  GrantAdminResultFromDocumentSchema,
} from "@/server/schemas/user/grant-admin";
import {
  type InviteInput,
  InviteInputSchema,
  type InviteResult,
  InviteResultSchema,
} from "@/server/schemas/user/invite";
import {
  AccessRequestFromDocumentSchema,
  type People,
  PeopleSchema,
  PersonFromDocumentSchema,
} from "@/server/schemas/user/people";
import {
  type RevokeResult,
  RevokeResultSchema,
} from "@/server/schemas/user/revoke";
import {
  type SignInIdentity,
  SignInIdentitySchema,
  type SignInResult,
  SignInResultSchema,
} from "@/server/schemas/user/sign-in";

export type UserDeps = {
  users: UserRepository;
  /** Remover o acesso encerra as sessões do User. */
  sessions: SessionRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/** Os Users do app e o acesso a ele (ver GLOSSARY.md e a spec 0004). */
export class UserService {
  /**
   * Quantas vezes `signIn` e `invite` tentam de novo quando outra escrita
   * mexe no mesmo documento ao mesmo tempo.
   */
  private static readonly MAX_WRITE_ATTEMPTS = 3;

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
      // outra escrita criou o mesmo pedido ou mudou o achado: lê de novo
      if (attempt >= UserService.MAX_WRITE_ATTEMPTS) {
        throw new Error(`Sign-in for ${identity.email} kept colliding`);
      }
    }
  }

  /**
   * Grava a entrada no documento achado (ou num pedido novo). Devolve
   * `null` se outra escrita chegou antes (criou o mesmo pedido, ou mudou o
   * status do achado), para ler de novo.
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
    // só se ninguém mudou o status depois da leitura: uma aprovação ou um
    // convite nesse meio-tempo não volta a ser pedido
    else if (found)
      saved = await users.updateIfStatus(found._id, found.status, request);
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
   * A página "Pessoas": os pedidos de acesso, da tentativa mais recente
   * para a mais antiga, e quem tem acesso (os convidados e os ativos), em
   * ordem de nome, com os sem nome (quem ainda não entrou) no fim, por
   * e-mail.
   */
  async people(): Promise<People> {
    const [found, requested] = await Promise.all([
      this.deps.users.find({ status: { $in: ["invited", "active"] } }),
      this.deps.users.find(
        { status: "requested" },
        { sort: { lastAttemptAt: -1, _id: -1 } },
      ),
    ]);
    const requests = requested.map((doc) =>
      AccessRequestFromDocumentSchema.parse(doc),
    );
    const users = found
      .map((doc) => PersonFromDocumentSchema.parse(doc))
      .sort(
        (a, b) =>
          UserService.compareNames(a.name, b.name) ||
          a.email.localeCompare(b.email, "pt-BR"),
      );
    return PeopleSchema.parse({ requests, users });
  }

  /**
   * Aprova um Access Request: a pessoa passa a ter acesso como `member`
   * (mesmo quem era Admin antes de ter o acesso removido), já `active`,
   * com a conta Google, o nome e a foto do pedido, e entra como User na
   * próxima vez. Um id que não é de um pedido não apagado dá
   * `access_request_not_found`.
   */
  async approve(id: string): Promise<AccessRequestResult> {
    const request = await this.requestById(id);
    // outra escrita (aprovar, dispensar) pode ter chegado depois da leitura
    const approved = await this.deps.users.updateIfStatus(
      request._id,
      "requested",
      { status: UserService.grantedStatus(request), role: "member" },
    );
    if (!approved) throw UserService.requestNotFound(id);
    return AccessRequestResultSchema.parse({ ok: true });
  }

  /**
   * Dispensa um Access Request (soft delete): ele sai da lista, e uma nova
   * tentativa de entrar o restaura. Um id que não é de um pedido não
   * apagado dá `access_request_not_found`.
   */
  async dismiss(id: string): Promise<AccessRequestResult> {
    const request = await this.requestById(id);
    const dismissed = await this.deps.users.softDeleteIfStatus(
      request._id,
      "requested",
    );
    if (!dismissed) throw UserService.requestNotFound(id);
    return AccessRequestResultSchema.parse({ ok: true });
  }

  /** O Access Request não apagado do id, ou `access_request_not_found`. */
  private async requestById(id: string): Promise<User> {
    let found: User | null = null;
    if (ObjectId.isValid(id)) {
      found = await this.deps.users.findById(new ObjectId(id));
    }
    if (found?.status !== "requested") throw UserService.requestNotFound(id);
    return found;
  }

  private static requestNotFound(id: string): NotFoundError {
    return new NotFoundError(
      "access_request_not_found",
      `Access request ${id} not found`,
      { context: { userId: id } },
    );
  }

  /** Nomes em ordem alfabética, com os ausentes no fim. */
  private static compareNames(a: string | null, b: string | null): number {
    if (a === b) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    return a.localeCompare(b, "pt-BR", { sensitivity: "base" });
  }

  /**
   * Convida um e-mail: a pessoa passa a ter acesso como `member`. Um e-mail
   * novo vira um Invite; um Access Request, ou quem teve o acesso
   * removido, volta a ter acesso (a Collection e a Wishlist seguem o
   * documento). Quem já tem acesso fica como está: é idempotente.
   */
  async invite(input: InviteInput): Promise<InviteResult> {
    const { email } = validate(InviteInputSchema, input);
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await this.saveInvite(email);
        if (result) return result;
      } catch (error) {
        // outra escrita apagou ou restaurou o documento entre a leitura e
        // aqui: lê de novo
        if (!(error instanceof NotFoundError)) throw error;
      }
      // ou outra chamada criou o mesmo e-mail ao mesmo tempo: segue com ele
      if (attempt >= UserService.MAX_WRITE_ATTEMPTS) {
        throw new Error(`Invite for ${email} kept colliding`);
      }
    }
  }

  /**
   * Grava o convite no documento do e-mail (ou num novo). Devolve `null`
   * se outra chamada criou o mesmo e-mail ao mesmo tempo.
   */
  private async saveInvite(email: string): Promise<InviteResult | null> {
    const { users } = this.deps;
    const found = await users.findByEmail(email);
    if (!found) {
      const created = await users.createUnlessDuplicate({
        email,
        status: "invited",
        role: "member",
        googleId: null,
        name: null,
        avatarUrl: null,
        lastAttemptAt: null,
      });
      if (!created) return null;
      return UserService.inviteResult(created);
    }
    if (UserService.hasGrant(found)) return UserService.inviteResult(found);

    const access = {
      status: UserService.grantedStatus(found),
      role: "member",
    } as const;
    if (found.deletedAt) {
      return UserService.inviteResult(await users.restore(found._id, access));
    }
    return UserService.inviteResult(await users.update(found._id, access));
  }

  private static inviteResult(user: User): InviteResult {
    return InviteResultSchema.parse({ id: user._id.toHexString() });
  }

  /**
   * Remove o acesso de quem tem (convidado ou ativo): o documento é
   * apagado, as sessões dele terminam, e a Collection e a Wishlist ficam
   * guardadas, para um novo convite devolver. Ninguém remove o próprio
   * acesso (`user_self_change`), nem o do último Admin ativo
   * (`last_admin`; um Admin só convidado não conta, porque talvez nunca
   * entre).
   */
  async revoke(actorId: ObjectId, id: string): Promise<RevokeResult> {
    const { users, sessions } = this.deps;
    const target = await this.personById(id);
    if (target._id.equals(actorId)) {
      throw new ConflictError(
        "user_self_change",
        "Users cannot change their own access",
        { context: { userId: id } },
      );
    }
    const lastAdmin = new ConflictError(
      "last_admin",
      "The last active Admin cannot lose access",
      { context: { userId: id } },
    );
    const isAdmin = UserService.isActiveAdmin(target);
    if (isAdmin && (await this.activeAdmins()) <= 1) throw lastAdmin;
    await users.softDelete(target._id);
    // dois Admins removendo um ao outro ao mesmo tempo passam os dois
    // pela conta acima: quem ficou sem Admin desfaz a sua remoção
    if (isAdmin && (await this.activeAdmins()) === 0) {
      await users.restore(target._id);
      throw lastAdmin;
    }
    await sessions.endAllOf(target._id);
    return RevokeResultSchema.parse({ ok: true });
  }

  /** Quantos Admins ativos, não apagados, o app tem. */
  private activeAdmins(): Promise<number> {
    return this.deps.users.count({ role: "admin", status: "active" });
  }

  /** O User com acesso (convidado ou ativo) do id, ou `user_not_found`. */
  private async personById(id: string): Promise<User> {
    let found: User | null = null;
    if (ObjectId.isValid(id)) {
      found = await this.deps.users.findById(new ObjectId(id));
    }
    if (!found || found.status === "requested") {
      throw new NotFoundError("user_not_found", `User ${id} has no access`, {
        context: { userId: id },
      });
    }
    return found;
  }

  private static isActiveAdmin(user: User): boolean {
    return user.role === "admin" && user.status === "active";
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

  /** Conceder o acesso como Admin. */
  private static adminAccess(user: User): {
    status: UserStatus;
    role: "admin";
  } {
    return { status: UserService.grantedStatus(user), role: "admin" };
  }

  /**
   * O `status` de quem recebe o acesso: `active` se a conta Google já
   * entrou alguma vez (tem `googleId`), `invited` se ainda não.
   */
  private static grantedStatus(user: User): UserStatus {
    if (user.googleId !== null) return "active";
    return "invited";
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
