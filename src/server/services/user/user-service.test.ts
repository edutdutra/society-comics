import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { NewUser } from "@/server/repositories/user-repository";
import type { SignInIdentity } from "@/server/schemas/user/sign-in";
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

/** Um documento de `users` com o e-mail dado, por padrão um User ativo. */
function user(email: string, overrides: Partial<NewUser> = {}): NewUser {
  return {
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

/** A identidade que o Google devolve, inventada. */
function identity(overrides: Partial<SignInIdentity> = {}): SignInIdentity {
  return {
    googleId: "g-ana",
    email: "ana@example.com",
    emailVerified: true,
    name: "Ana",
    avatarUrl: "https://example.com/ana.png",
    ...overrides,
  };
}

/** Uma Publication mínima, para a Collection de um User. */
function publication(): NewPublication {
  return {
    source: {
      name: "fake",
      code: "USR001",
      sku: "USR001",
      kind: "regular",
      url: "https://fake.test/usr001",
    },
    publisherCollection: null,
    isbn: null,
    title: "Publicação USR001",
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

/** Os documentos de `users` com o e-mail, inclusive os apagados. */
const documentsOf = (email: string) =>
  repos.users.find({ email }, { withDeleted: true });

describe("signIn de quem tem acesso", () => {
  it("de um convidado o torna ativo, com o googleId, o nome e a foto", async () => {
    const invited = await repos.users.create(
      user("ana@example.com", { status: "invited", role: "admin" }),
    );

    const result = await services.users.signIn(identity());

    expect(result).toEqual({
      result: "granted",
      userId: invited._id.toHexString(),
    });
    const [doc] = await documentsOf("ana@example.com");
    expect(doc).toMatchObject({
      status: "active",
      role: "admin",
      googleId: "g-ana",
      name: "Ana",
      avatarUrl: "https://example.com/ana.png",
    });
  });

  it("de um ativo atualiza o nome e a foto", async () => {
    await repos.users.create(
      user("ana@example.com", { googleId: "g-ana", name: "Ana Antiga" }),
    );

    await services.users.signIn(identity({ avatarUrl: null }));

    const [doc] = await documentsOf("ana@example.com");
    expect(doc).toMatchObject({ name: "Ana", avatarUrl: null });
  });

  it("reconhece o User pelo googleId mesmo com outro e-mail, e atualiza o e-mail", async () => {
    const active = await repos.users.create(
      user("ana@example.com", { googleId: "g-ana" }),
    );

    const result = await services.users.signIn(
      identity({ email: "ana.nova@example.com" }),
    );

    expect(result).toEqual({
      result: "granted",
      userId: active._id.toHexString(),
    });
    expect(await documentsOf("ana@example.com")).toHaveLength(0);
    expect(await documentsOf("ana.nova@example.com")).toHaveLength(1);
  });

  it("se o e-mail novo da conta Google já é de outro documento, entra pela conta e mantém o e-mail antigo", async () => {
    const active = await repos.users.create(
      user("ana@example.com", { googleId: "g-ana" }),
    );
    await repos.users.create(
      user("ana.nova@example.com", { status: "invited" }),
    );

    const result = await services.users.signIn(
      identity({ email: "ana.nova@example.com" }),
    );

    expect(result).toEqual({
      result: "granted",
      userId: active._id.toHexString(),
    });
    expect(await documentsOf("ana@example.com")).toHaveLength(1);
  });

  it("um e-mail ligado a outra conta Google não é entregue a esta: a entrada falha", async () => {
    await repos.users.create(
      user("ana@example.com", { googleId: "g-outra-pessoa" }),
    );

    await expect(services.users.signIn(identity())).rejects.toMatchObject({
      code: "record_conflict",
    });
    const [doc] = await documentsOf("ana@example.com");
    expect(doc?.googleId).toBe("g-outra-pessoa");
  });

  it("trata o e-mail sem diferença de maiúsculas", async () => {
    await repos.users.create(user("ana@example.com", { status: "invited" }));

    const result = await services.users.signIn(
      identity({ email: "Ana@Example.com" }),
    );

    expect(result.result).toBe("granted");
  });
});

describe("signIn de quem não tem acesso", () => {
  it("sem documento, cria um Access Request; de novo, atualiza o mesmo pedido", async () => {
    const first = new Date();
    const result = await services.users.signIn(identity());
    await services.users.signIn(identity({ name: "Ana Maria" }));

    expect(result).toEqual({ result: "requested", email: "ana@example.com" });
    const docs = await documentsOf("ana@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      status: "requested",
      role: "member",
      googleId: "g-ana",
      name: "Ana Maria",
    });
    expect(docs[0]?.lastAttemptAt?.getTime()).toBeGreaterThanOrEqual(
      first.getTime(),
    );
  });

  it.each<[string, Partial<NewUser>]>([
    ["um pedido dispensado", { status: "requested", googleId: "g-ana" }],
    ["quem teve o acesso removido", { status: "active", googleId: "g-ana" }],
    ["um convite removido", { status: "invited" }],
  ])("restaura %s como Access Request, sem acesso e com o papel de antes", async (_name, overrides) => {
    const removed = await repos.users.create(
      user("ana@example.com", { role: "admin", ...overrides }),
    );
    await repos.users.softDelete(removed._id);

    const result = await services.users.signIn(identity());

    expect(result).toEqual({ result: "requested", email: "ana@example.com" });
    const docs = await documentsOf("ana@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({
      _id: removed._id,
      status: "requested",
      role: "admin",
      deletedAt: null,
    });
  });

  it("com o e-mail não verificado, falha com validation_failed e não grava nada", async () => {
    await expect(
      services.users.signIn(identity({ emailVerified: false })),
    ).rejects.toMatchObject({ code: "validation_failed" });
    expect(await repos.users.count({}, { withDeleted: true })).toBe(0);
  });

  it("duas entradas ao mesmo tempo de quem foi removido restauram o pedido, sem falhar", async () => {
    const removed = await repos.users.create(
      user("ana@example.com", { googleId: "g-ana" }),
    );
    await repos.users.softDelete(removed._id);

    const results = await Promise.all([
      services.users.signIn(identity()),
      services.users.signIn(identity()),
    ]);

    expect(results.map((result) => result.result)).toEqual([
      "requested",
      "requested",
    ]);
    expect(await documentsOf("ana@example.com")).toHaveLength(1);
  });

  it("duas entradas ao mesmo tempo deixam um pedido só", async () => {
    await Promise.all([
      services.users.signIn(identity()),
      services.users.signIn(identity()),
    ]);

    expect(await documentsOf("ana@example.com")).toHaveLength(1);
  });
});

describe("grantAdmin", () => {
  it("de um e-mail novo, cria um Admin convidado", async () => {
    const result = await services.users.grantAdmin({
      email: "nova@example.com",
    });

    expect(result).toMatchObject({
      email: "nova@example.com",
      status: "invited",
      outcome: "created",
    });
    const docs = await documentsOf("nova@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ status: "invited", role: "admin" });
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

describe("invite", () => {
  it("cria um convidado member para um e-mail novo", async () => {
    const { id } = await services.users.invite({ email: " Bia@Example.com " });

    const [doc] = await documentsOf("bia@example.com");
    expect(doc?._id.toHexString()).toBe(id);
    expect(doc).toMatchObject({ status: "invited", role: "member" });
  });

  it("é idempotente: convidar de novo não cria outro nem muda quem já tem acesso", async () => {
    const admin = await repos.users.create(
      user("bia@example.com", { role: "admin", googleId: "g-bia" }),
    );

    const { id } = await services.users.invite({ email: "bia@example.com" });
    await services.users.invite({ email: "bia@example.com" });

    expect(id).toBe(admin._id.toHexString());
    const docs = await documentsOf("bia@example.com");
    expect(docs).toHaveLength(1);
    expect(docs[0]).toMatchObject({ status: "active", role: "admin" });
  });

  it("torna active quem pediu acesso", async () => {
    await repos.users.create(
      user("bia@example.com", { status: "requested", googleId: "g-bia" }),
    );

    await services.users.invite({ email: "bia@example.com" });

    const [doc] = await documentsOf("bia@example.com");
    expect(doc).toMatchObject({ status: "active", deletedAt: null });
  });

  it("devolve o acesso a quem foi removido, com a Collection e a Wishlist", async () => {
    const admin = await repos.users.create(
      user("ana@example.com", { role: "admin", googleId: "g-ana" }),
    );
    const bia = await repos.users.create(
      user("bia@example.com", { googleId: "g-bia", name: "Bia" }),
    );
    const pub = await repos.publications.create(publication());
    await services.collection.add(bia._id, pub._id.toHexString());
    await services.users.revoke(admin._id, bia._id.toHexString());

    const { id } = await services.users.invite({ email: "bia@example.com" });

    expect(id).toBe(bia._id.toHexString());
    const { users } = await services.users.people();
    expect(users.map(({ email }) => email)).toContain("bia@example.com");
    const mine = await services.catalog.searchPublications(
      { scope: "collection", sort: "added", page: 1 },
      bia._id,
    );
    expect(mine.total).toBe(1);
  });

  it("recusa um e-mail inválido", async () => {
    await expect(
      services.users.invite({ email: "não é e-mail" }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });
});

describe("revoke", () => {
  async function adminAndMember() {
    const admin = await repos.users.create(
      user("ana@example.com", { role: "admin", googleId: "g-ana" }),
    );
    const member = await repos.users.create(
      user("bia@example.com", { googleId: "g-bia" }),
    );
    return { admin, member };
  }

  it("tira a pessoa de people(), encerra as sessões dela e mantém a Collection", async () => {
    const { admin, member } = await adminAndMember();
    const { token } = await services.sessions.create(member._id);
    const pub = await repos.publications.create(publication());
    await services.collection.add(member._id, pub._id.toHexString());

    await services.users.revoke(admin._id, member._id.toHexString());

    const { users } = await services.users.people();
    expect(users.map(({ email }) => email)).toEqual(["ana@example.com"]);
    expect(await services.sessions.resolve(token)).toBeNull();
    expect(await repos.sessions.count({ userId: member._id })).toBe(0);
    expect(await repos.collectionItems.count({ userId: member._id })).toBe(1);
  });

  it("não deixa a pessoa remover o próprio acesso", async () => {
    const { admin } = await adminAndMember();

    await expect(
      services.users.revoke(admin._id, admin._id.toHexString()),
    ).rejects.toMatchObject({ code: "user_self_change" });
  });

  it("não remove o último Admin active, e um Admin só convidado não conta", async () => {
    const { admin } = await adminAndMember();
    const other = await repos.users.create(
      user("caio@example.com", { role: "admin", status: "invited" }),
    );
    await repos.users.update(admin._id, { role: "member" });
    const last = await repos.users.create(
      user("dani@example.com", { role: "admin", googleId: "g-dani" }),
    );

    await expect(
      services.users.revoke(other._id, last._id.toHexString()),
    ).rejects.toMatchObject({ code: "last_admin" });
  });

  it("dois Admins removendo um ao outro ao mesmo tempo deixam pelo menos um Admin", async () => {
    const ana = await repos.users.create(
      user("ana@example.com", { role: "admin", googleId: "g-ana" }),
    );
    const caio = await repos.users.create(
      user("caio@example.com", { role: "admin", googleId: "g-caio" }),
    );

    await Promise.allSettled([
      services.users.revoke(ana._id, caio._id.toHexString()),
      services.users.revoke(caio._id, ana._id.toHexString()),
    ]);

    expect(
      await repos.users.count({ role: "admin", status: "active" }),
    ).toBeGreaterThanOrEqual(1);
  });

  it("remove um Admin quando há outro Admin active", async () => {
    const { admin } = await adminAndMember();
    const other = await repos.users.create(
      user("caio@example.com", { role: "admin", googleId: "g-caio" }),
    );

    await services.users.revoke(admin._id, other._id.toHexString());

    const { users } = await services.users.people();
    expect(users.map(({ email }) => email)).not.toContain("caio@example.com");
  });

  it.each([
    ["um id que não existe", "6b0000000000000000000000"],
    ["um id inválido", "x"],
  ])("dá user_not_found para %s", async (_case, id) => {
    const { admin } = await adminAndMember();

    await expect(services.users.revoke(admin._id, id)).rejects.toMatchObject({
      code: "user_not_found",
    });
  });

  it("dá user_not_found para quem só pediu acesso ou já foi removido", async () => {
    const { admin, member } = await adminAndMember();
    const requested = await repos.users.create(
      user("caio@example.com", { status: "requested", googleId: "g-caio" }),
    );
    await services.users.revoke(admin._id, member._id.toHexString());

    for (const id of [requested._id, member._id]) {
      await expect(
        services.users.revoke(admin._id, id.toHexString()),
      ).rejects.toMatchObject({ code: "user_not_found" });
    }
  });
});

describe("people", () => {
  it("lista convidados e ativos em ordem de nome, com os sem nome no fim, por e-mail", async () => {
    await repos.users.createMany([
      user("zeca@example.com", { name: "Zeca", googleId: "g-zeca" }),
      user("bia@example.com", { status: "invited" }),
      user("ana@example.com", {
        name: "Ana",
        googleId: "g-ana",
        role: "admin",
      }),
      user("aaron@example.com", { status: "invited" }),
      user("edu@example.com", { name: "Éder", googleId: "g-edu" }),
      user("pedido@example.com", { status: "requested", googleId: "g-p" }),
    ]);

    const { users } = await services.users.people();

    expect(users.map(({ email }) => email)).toEqual([
      "ana@example.com",
      "edu@example.com",
      "zeca@example.com",
      "aaron@example.com",
      "bia@example.com",
    ]);
    expect(users[0]).toEqual({
      id: expect.any(String),
      email: "ana@example.com",
      name: "Ana",
      avatarUrl: null,
      status: "active",
      role: "admin",
    });
  });
});

describe("pedidos de acesso", () => {
  /** Um pedido, como o `signIn` de quem não tem acesso o deixa. */
  async function request(name: string, at: string) {
    return repos.users.create(
      user(`${name.toLowerCase()}@example.com`, {
        status: "requested",
        googleId: `g-${name.toLowerCase()}`,
        name,
        avatarUrl: `https://example.com/${name.toLowerCase()}.png`,
        lastAttemptAt: new Date(at),
      }),
    );
  }

  it("people() traz os pedidos, da tentativa mais recente para a mais antiga", async () => {
    await request("Bia", "2026-12-01T10:00:00Z");
    await request("Caio", "2026-12-03T10:00:00Z");
    await repos.users.create(user("ativo@example.com", { googleId: "g-a" }));

    const { requests, users } = await services.users.people();

    expect(requests).toEqual([
      {
        id: expect.any(String),
        email: "caio@example.com",
        name: "Caio",
        avatarUrl: "https://example.com/caio.png",
        lastAttemptAt: new Date("2026-12-03T10:00:00Z"),
      },
      expect.objectContaining({ email: "bia@example.com" }),
    ]);
    expect(users.map(({ email }) => email)).toEqual(["ativo@example.com"]);
  });

  it("approve torna o pedido active, já com googleId, nome e foto, e a pessoa entra como User", async () => {
    const bia = await request("Bia", "2026-12-01T10:00:00Z");

    expect(await services.users.approve(bia._id.toHexString())).toEqual({
      ok: true,
    });

    const { requests, users } = await services.users.people();
    expect(requests).toEqual([]);
    expect(users).toEqual([
      {
        id: bia._id.toHexString(),
        email: "bia@example.com",
        name: "Bia",
        avatarUrl: "https://example.com/bia.png",
        status: "active",
        role: "member",
      },
    ]);
    const signIn = await services.users.signIn(
      identity({
        googleId: "g-bia",
        email: "bia@example.com",
        name: "Bia",
        avatarUrl: "https://example.com/bia.png",
      }),
    );
    expect(signIn).toEqual({
      result: "granted",
      userId: bia._id.toHexString(),
    });
  });

  it("approve de quem era Admin e teve o acesso removido devolve o acesso como member", async () => {
    const old = await request("Bia", "2026-12-01T10:00:00Z");
    await repos.users.update(old._id, { role: "admin" });

    await services.users.approve(old._id.toHexString());

    const { users } = await services.users.people();
    expect(users[0]?.role).toBe("member");
  });

  it("dismiss tira o pedido de people(), e um novo signIn daquela pessoa o restaura", async () => {
    const bia = await request("Bia", "2026-12-01T10:00:00Z");

    expect(await services.users.dismiss(bia._id.toHexString())).toEqual({
      ok: true,
    });
    expect((await services.users.people()).requests).toEqual([]);

    await services.users.signIn(
      identity({ googleId: "g-bia", email: "bia@example.com", name: "Bia" }),
    );

    const { requests } = await services.users.people();
    expect(requests.map(({ id }) => id)).toEqual([bia._id.toHexString()]);
  });

  it.each([
    "approve",
    "dismiss",
  ] as const)("%s dá access_request_not_found para id inexistente, inválido, apagado ou que não é pedido", async (action) => {
    const gone = await request("Bia", "2026-12-01T10:00:00Z");
    await services.users.dismiss(gone._id.toHexString());
    const active = await repos.users.create(
      user("ativo@example.com", { googleId: "g-a" }),
    );
    const invited = await repos.users.create(
      user("convite@example.com", { status: "invited" }),
    );

    for (const id of [
      "65a000000000000000000000",
      "nao-e-id",
      gone._id.toHexString(),
      active._id.toHexString(),
      invited._id.toHexString(),
    ]) {
      await expect(services.users[action](id)).rejects.toMatchObject({
        code: "access_request_not_found",
        status: 404,
      });
    }
    expect((await services.users.people()).users).toHaveLength(2);
  });

  it("aprovar e dispensar o mesmo pedido ao mesmo tempo: só um vale, e o outro dá access_request_not_found", async () => {
    for (const name of ["Bia", "Caio", "Duda", "Edu", "Fabi"]) {
      const asked = await request(name, "2026-12-01T10:00:00Z");
      const id = asked._id.toHexString();

      const [approved, dismissed] = await Promise.allSettled([
        services.users.approve(id),
        services.users.dismiss(id),
      ]);

      const failed = [approved, dismissed].filter(
        (result) => result.status === "rejected",
      );
      expect(failed).toEqual([
        {
          status: "rejected",
          reason: expect.objectContaining({ code: "access_request_not_found" }),
        },
      ]);
      const doc = await repos.users.findById(asked._id, { withDeleted: true });
      if (approved.status === "fulfilled") {
        expect(doc).toMatchObject({ status: "active", deletedAt: null });
      } else {
        expect(doc).toMatchObject({ status: "requested" });
        expect(doc?.deletedAt).toBeInstanceOf(Date);
      }
    }
  });

  it("uma nova tentativa de entrar ao mesmo tempo da aprovação não desfaz a aprovação", async () => {
    for (const name of ["Bia", "Caio", "Duda", "Edu", "Fabi"]) {
      const login = name.toLowerCase();
      const asked = await request(name, "2026-12-01T10:00:00Z");

      await Promise.all([
        services.users.signIn(
          identity({ googleId: `g-${login}`, email: `${login}@example.com` }),
        ),
        services.users.approve(asked._id.toHexString()),
      ]);

      const doc = await repos.users.findById(asked._id);
      expect(doc?.status).toBe("active");
    }
  });
});
