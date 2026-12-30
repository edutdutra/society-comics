import { type Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { NewUser } from "@/server/repositories/user-repository";
import { createServices, type Services } from "@/server/services";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let services: Services;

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
  services = await createServices(db);
});

/** Uma Publication mínima, inventada. */
function publication(code: string): NewPublication {
  return {
    source: {
      name: "fake",
      code,
      sku: code,
      kind: "regular",
      url: `https://fake.test/${code.toLowerCase()}`,
    },
    publisherCollection: null,
    isbn: null,
    title: `Publicação ${code}`,
    pages: null,
    binding: null,
    releaseDate: "2026-01-01",
    authors: [],
    editorial: null,
    isPreSale: false,
    coverUrl: null,
    variants: [],
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: false,
    missingFields: [],
  };
}

/** Um documento de `users` com o e-mail dado, como o login os deixará. */
function user(email: string, overrides: Partial<NewUser> = {}): NewUser {
  return {
    isOwner: false,
    email,
    status: "active",
    role: "member",
    googleId: null,
    name: null,
    avatarUrl: null,
    lastAttemptAt: null,
    ...overrides,
  };
}

/** Quantas Publications o User tem na Collection, e quantas quer. */
async function listsOf(userId: ObjectId) {
  const query = { sort: "added", page: 1 } as const;
  const [collection, wishlist] = await Promise.all([
    services.catalog.searchPublications(
      { ...query, scope: "collection" },
      userId,
    ),
    services.catalog.searchPublications(
      { ...query, scope: "wishlist" },
      userId,
    ),
  ]);
  return { collection: collection.total, wishlist: wishlist.total };
}

/** Os documentos de `users` com o e-mail, inclusive os apagados. */
const documentsOf = (email: string) =>
  repos.users.find({ email }, { withDeleted: true });

describe("ownerId com o dono gravado antes do login", () => {
  const legacyOwner = (deletedAt: Date | null) => ({
    _id: new ObjectId(),
    isOwner: true,
    name: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt,
  });

  it.each([
    ["ativo", null],
    ["apagado", new Date()],
  ])("um dono %s ganha os campos do acesso e segue sendo o User do app", async (_name, deletedAt) => {
    const legacy = legacyOwner(deletedAt);
    await db.collection("users").insertOne(legacy);

    expect(await services.users.ownerId()).toEqual(legacy._id);
    expect(await repos.users.findById(legacy._id)).toMatchObject({
      email: null,
      status: "active",
      role: "admin",
      googleId: null,
      avatarUrl: null,
      lastAttemptAt: null,
      deletedAt: null,
    });
  });
});

describe("grantAdmin", () => {
  it("adota o dono provisório: o e-mail passa a ter a Collection e a Wishlist dele, como Admin convidado", async () => {
    const owner = await services.users.ownerId();
    const [owned, wanted] = await repos.publications.createMany([
      publication("ADM001"),
      publication("ADM002"),
    ]);
    if (!owned || !wanted) throw new Error("Publications not seeded");
    await services.collection.add(owner, owned._id.toHexString());
    await services.wishlist.add(owner, wanted._id.toHexString());

    const result = await services.users.grantAdmin({
      email: "eu@example.com",
    });

    expect(result).toEqual({
      userId: owner.toHexString(),
      email: "eu@example.com",
      status: "invited",
      outcome: "adopted",
    });
    expect(await listsOf(owner)).toEqual({ collection: 1, wishlist: 1 });
    const [adopted] = await documentsOf("eu@example.com");
    expect(adopted).toMatchObject({ status: "invited", role: "admin" });
  });

  it("adota o dono gravado antes do login, sem os campos novos", async () => {
    const legacy = {
      _id: new ObjectId(),
      isOwner: true,
      name: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    };
    await db.collection("users").insertOne(legacy);

    const result = await services.users.grantAdmin({
      email: "eu@example.com",
    });

    expect(result).toEqual({
      userId: legacy._id.toHexString(),
      email: "eu@example.com",
      status: "invited",
      outcome: "adopted",
    });
    expect(await services.users.ownerId()).toEqual(legacy._id);
  });

  it("depois da adoção, o app segue usando o mesmo User", async () => {
    const owner = await services.users.ownerId();

    await services.users.grantAdmin({ email: "eu@example.com" });

    expect(await services.users.ownerId()).toEqual(owner);
  });

  it("sem dono provisório, cria um Admin convidado", async () => {
    const result = await services.users.grantAdmin({
      email: "nova@example.com",
    });

    expect(result).toMatchObject({ status: "invited", outcome: "created" });
    const docs = await documentsOf("nova@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      _id: new ObjectId(result.userId),
      status: "invited",
      role: "admin",
    });
  });

  it("num banco novo, antes de alguém usar o app, o Admin criado é o User que o app passa a usar", async () => {
    const result = await services.users.grantAdmin({ email: "eu@example.com" });

    expect(result.outcome).toBe("created");
    expect((await services.users.ownerId()).toHexString()).toBe(result.userId);
    expect(await repos.users.count({}, { withDeleted: true })).toBe(1);
  });

  it("duas chamadas ao mesmo tempo com e-mails diferentes: só uma adota o dono, e cada e-mail fica com o seu documento", async () => {
    const owner = await services.users.ownerId();

    const results = await Promise.all([
      services.users.grantAdmin({ email: "a@example.com" }),
      services.users.grantAdmin({ email: "b@example.com" }),
    ]);

    expect(results.map((result) => result.outcome).sort()).toEqual([
      "adopted",
      "created",
    ]);
    const adopted = results.find((result) => result.outcome === "adopted");
    expect(adopted?.userId).toBe(owner.toHexString());
    expect(await documentsOf("a@example.com")).toHaveLength(1);
    expect(await documentsOf("b@example.com")).toHaveLength(1);
  });

  it("um dono provisório já adotado não é adotado de novo: outro e-mail vira outro Admin", async () => {
    const owner = await services.users.ownerId();
    await services.users.grantAdmin({ email: "eu@example.com" });

    const result = await services.users.grantAdmin({
      email: "outra@example.com",
    });

    expect(result.outcome).toBe("created");
    expect(result.userId).not.toBe(owner.toHexString());
    expect(await documentsOf("eu@example.com")).toHaveLength(1);
  });

  it.each<[string, Partial<NewUser>, "active" | "invited"]>([
    ["um User ativo, com conta Google", { googleId: "g-1" }, "active"],
    ["um convidado", { status: "invited" }, "invited"],
    [
      "um Access Request, com conta Google",
      { status: "requested", googleId: "g-2" },
      "active",
    ],
  ])("torna Admin %s, sem criar outro documento", async (_name, overrides, status) => {
    await services.users.ownerId();
    const existing = await repos.users.create(
      user("amiga@example.com", overrides),
    );

    const result = await services.users.grantAdmin({
      email: "amiga@example.com",
    });

    expect(result).toEqual({
      userId: existing._id.toHexString(),
      email: "amiga@example.com",
      status,
      outcome: "granted",
    });
    const docs = await documentsOf("amiga@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ status, role: "admin" });
  });

  it("restaura um e-mail apagado como Admin, active se já tem googleId e invited se não tem", async () => {
    const withGoogle = await repos.users.create(
      user("antiga@example.com", { googleId: "g-3" }),
    );
    const withoutGoogle = await repos.users.create(
      user("convite@example.com", { status: "invited" }),
    );
    await repos.users.softDelete(withGoogle._id);
    await repos.users.softDelete(withoutGoogle._id);

    const restored = await services.users.grantAdmin({
      email: "antiga@example.com",
    });
    const reinvited = await services.users.grantAdmin({
      email: "convite@example.com",
    });

    expect(restored).toMatchObject({
      userId: withGoogle._id.toHexString(),
      status: "active",
      outcome: "restored",
    });
    expect(reinvited).toMatchObject({
      userId: withoutGoogle._id.toHexString(),
      status: "invited",
      outcome: "restored",
    });
    const [doc] = await documentsOf("antiga@example.com");
    expect(doc).toMatchObject({ deletedAt: null, role: "admin" });
  });

  it("guarda o e-mail em minúsculas e sem espaços: o mesmo e-mail com outra caixa é o mesmo documento", async () => {
    const first = await services.users.grantAdmin({
      email: "  Nova@Example.COM ",
    });
    const second = await services.users.grantAdmin({
      email: "nova@example.com",
    });

    expect(first.email).toBe("nova@example.com");
    expect(second.userId).toBe(first.userId);
    expect(await documentsOf("nova@example.com")).toHaveLength(1);
  });

  it("duas chamadas ao mesmo tempo para o mesmo e-mail deixam um documento só", async () => {
    const results = await Promise.all([
      services.users.grantAdmin({ email: "nova@example.com" }),
      services.users.grantAdmin({ email: "nova@example.com" }),
    ]);

    expect(new Set(results.map((result) => result.userId)).size).toBe(1);
    expect(await documentsOf("nova@example.com")).toHaveLength(1);
  });

  it("recusa um e-mail inválido com validation_failed", async () => {
    await expect(
      services.users.grantAdmin({ email: "não é e-mail" }),
    ).rejects.toMatchObject({
      code: "validation_failed",
      fields: { email: expect.any(String) },
    });
  });
});
