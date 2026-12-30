import { createHash, randomBytes } from "node:crypto";
import type { ObjectId } from "mongodb";
import { NotFoundError } from "@/server/errors";
import type { SessionRepository } from "@/server/repositories/session-repository";
import type { UserRepository } from "@/server/repositories/user-repository";
import type { User } from "@/server/schemas/models/user";
import {
  type CreatedSession,
  CreatedSessionSchema,
  type CurrentUser,
  CurrentUserFromDocumentSchema,
} from "@/server/schemas/session/current-user";

export type SessionDeps = {
  sessions: SessionRepository;
  users: UserRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/**
 * As sessões de quem entrou com Google (spec 0004, "SessionService"). O
 * token é aleatório e vai só no cookie; o banco guarda o hash dele. Só um
 * User `active` tem sessão, e resolver confere o acesso de novo.
 */
export class SessionService {
  /** A validade: 30 dias a partir da última renovação. */
  static readonly TTL_MS = 30 * 24 * 60 * 60 * 1000;

  /** Renova no máximo uma vez por dia, para limitar as escritas no banco. */
  private static readonly RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

  /** Bytes aleatórios do token. */
  private static readonly TOKEN_BYTES = 32;

  constructor(private readonly deps: SessionDeps) {}

  /** Abre uma sessão; `user_not_found` se o User não está `active`. */
  async create(userId: ObjectId): Promise<CreatedSession> {
    const user = await this.deps.users.findById(userId);
    if (!SessionService.hasAccess(user)) {
      throw new NotFoundError(
        "user_not_found",
        `User ${userId} has no access`,
        { context: { userId: userId.toHexString() } },
      );
    }
    const token = randomBytes(SessionService.TOKEN_BYTES).toString("base64url");
    const now = this.now();
    const expiresAt = SessionService.expiryFrom(now);
    await this.deps.sessions.create({
      userId,
      tokenHash: SessionService.hash(token),
      expiresAt,
      renewedAt: now,
    });
    return CreatedSessionSchema.parse({ token, expiresAt });
  }

  /**
   * Quem é o dono do token, ou `null` se o token é desconhecido, a sessão
   * venceu ou foi encerrada, ou o User perdeu o acesso. Renova a sessão
   * renovada há mais de um dia.
   */
  async resolve(token: string): Promise<CurrentUser | null> {
    if (token === "") return null;
    const { sessions, users } = this.deps;
    const session = await sessions.findByTokenHash(SessionService.hash(token));
    const now = this.now();
    if (!session || session.expiresAt <= now) return null;
    const user = await users.findById(session.userId);
    if (!SessionService.hasAccess(user)) return null;

    const renewedFor = now.getTime() - session.renewedAt.getTime();
    if (renewedFor > SessionService.RENEW_AFTER_MS) {
      await sessions.update(session._id, {
        expiresAt: SessionService.expiryFrom(now),
        renewedAt: now,
      });
    }
    return CurrentUserFromDocumentSchema.parse(user);
  }

  /** Encerra a sessão do token. Não falha se ela já não existe. */
  async end(token: string): Promise<void> {
    const { sessions } = this.deps;
    const session = await sessions.findByTokenHash(SessionService.hash(token));
    if (!session) return;
    try {
      await sessions.softDelete(session._id);
    } catch (error) {
      // outra chamada encerrou entre a leitura e aqui
      if (!(error instanceof NotFoundError)) throw error;
    }
  }

  /** Se o documento é de um User com acesso: não apagado e `active`. */
  private static hasAccess(user: User | null): user is User {
    return user !== null && user.status === "active";
  }

  private static hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private static expiryFrom(now: Date): Date {
    return new Date(now.getTime() + SessionService.TTL_MS);
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}
