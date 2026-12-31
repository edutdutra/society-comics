import { createHash } from "node:crypto";
import type { Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewUser } from "@/server/repositories/user-repository";
import { SessionService } from "@/server/services/session/session-service";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
/** O relógio dos services: os testes o avançam. */
let clock: Date;
let sessions: SessionService;

const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  mongo = await startTestMongo();
  db = mongo.db;
});

afterAll(async () => {
  await mongo.stop();
});

beforeEach(async () => {
  await db.dropDatabase();
  repos = await createRepositories(db);
  clock = new Date("2026-03-01T12:00:00Z");
  sessions = new SessionService({
    sessions: repos.sessions,
    users: repos.users,
    now: () => clock,
  });
});

/** Avança o relógio dos services. */
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

/** Um documento de `users`, por padrão um User ativo. */
async function user(overrides: Partial<NewUser> = {}): Promise<ObjectId> {
  const created = await repos.users.create({
    email: "ana@example.com",
    status: "active",
    role: "member",
    googleId: "g-ana",
    name: "Ana",
    avatarUrl: "https://example.com/ana.png",
    lastAttemptAt: null,
    ...overrides,
  });
  return created._id;
}

describe("create e resolve", () => {
  it("criam a sessão e a resolvem no User dela", async () => {
    const id = await user({ role: "admin" });

    const { token, expiresAt } = await sessions.create(id);

    expect(expiresAt).toEqual(new Date(clock.getTime() + 30 * DAY));
    expect(await sessions.resolve(token)).toEqual({
      id: id.toHexString(),
      name: "Ana",
      avatarUrl: "https://example.com/ana.png",
      role: "admin",
    });
  });

  it("um token desconhecido dá null", async () => {
    await sessions.create(await user());

    expect(await sessions.resolve("token-inventado")).toBeNull();
    expect(await sessions.resolve("")).toBeNull();
  });

  it("o banco guarda só o hash do token", async () => {
    const { token } = await sessions.create(await user());

    const stored = await db.collection("sessions").find().toArray();
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored[0]?.tokenHash).toBe(
      createHash("sha256").update(token).digest("hex"),
    );
  });

  it.each<[string, Partial<NewUser>]>([
    ["convidado", { status: "invited", googleId: null }],
    ["Access Request", { status: "requested", role: "member" }],
  ])("create para um %s dá user_not_found", async (_name, overrides) => {
    const id = await user(overrides);

    await expect(sessions.create(id)).rejects.toMatchObject({
      code: "user_not_found",
    });
  });

  it("create para um User apagado dá user_not_found", async () => {
    const id = await user();
    await repos.users.softDelete(id);

    await expect(sessions.create(id)).rejects.toMatchObject({
      code: "user_not_found",
    });
  });
});

describe("validade", () => {
  it("uma sessão vencida dá null", async () => {
    const { token } = await sessions.create(await user());

    advance(30 * DAY + 1);

    expect(await sessions.resolve(token)).toBeNull();
  });

  it("resolver uma sessão renovada há mais de um dia a estende por mais 30 dias", async () => {
    const { token } = await sessions.create(await user());

    advance(DAY + 1);
    await sessions.resolve(token);
    advance(30 * DAY - 1);

    expect(await sessions.resolve(token)).not.toBeNull();
    const [stored] = await db.collection("sessions").find().toArray();
    expect(stored?.renewedAt).toEqual(clock);
  });

  it("resolver uma sessão renovada há menos de um dia não grava nada", async () => {
    const { token } = await sessions.create(await user());
    const [before] = await db.collection("sessions").find().toArray();

    advance(DAY - 1);
    await sessions.resolve(token);

    const [after] = await db.collection("sessions").find().toArray();
    expect(after).toEqual(before);
  });
});

describe("end e perda do acesso", () => {
  it("end encerra a sessão, e encerrar de novo não falha", async () => {
    const { token } = await sessions.create(await user());

    await sessions.end(token);
    await sessions.end(token);

    expect(await sessions.resolve(token)).toBeNull();
  });

  it("a sessão de um User apagado, ou que voltou a ser Access Request, dá null", async () => {
    const removed = await user();
    const requested = await user({
      email: "bia@example.com",
      googleId: "g-bia",
    });
    const first = await sessions.create(removed);
    const second = await sessions.create(requested);

    await repos.users.softDelete(removed);
    await repos.users.update(requested, { status: "requested" });

    expect(await sessions.resolve(first.token)).toBeNull();
    expect(await sessions.resolve(second.token)).toBeNull();
  });
});
