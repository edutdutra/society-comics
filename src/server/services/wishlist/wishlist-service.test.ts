import type { Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import { createServices, type Services } from "@/server/services";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let services: Services;
let owner: ObjectId;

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
  owner = (
    await repos.users.create({
      email: "eu@example.com",
      status: "active",
      role: "admin",
      googleId: "g-eu",
      name: "Eu",
      avatarUrl: null,
      lastAttemptAt: null,
    })
  )._id;
});

let nextCode = 1;

/** Uma Publication mínima, inventada, com uma capa variante. */
function publication(overrides: Partial<NewPublication> = {}): NewPublication {
  const code = `WSH${String(nextCode++).padStart(3, "0")}`;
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
    variants: [{ sku: `${code}V`, coverUrl: null }],
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: false,
    missingFields: [],
    ...overrides,
  };
}

/** Os desejos ativos do usuário na Publication, pelo SKU (`null` é "qualquer capa"). */
async function wishes(userId: ObjectId, publicationId: ObjectId) {
  const items = await repos.wishlistItems.find({ userId, publicationId });
  return items.map((item) => item.coverSku);
}

describe("add", () => {
  it('sem capa é "qualquer capa"', async () => {
    const pub = await repos.publications.create(publication());

    const change = await services.wishlist.add(owner, pub._id.toHexString());

    expect(change.added).toHaveLength(1);
    expect(change.removed).toEqual([]);
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });

  it("repetir não muda nada", async () => {
    const pub = await repos.publications.create(publication());
    await services.wishlist.add(owner, pub._id.toHexString());

    const change = await services.wishlist.add(owner, pub._id.toHexString());

    expect(change).toEqual({ added: [], removed: [] });
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });

  it('"qualquer capa" troca os desejos por capas específicas, que vão em removed', async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    const { item: specific } = await repos.wishlistItems.mark(
      { userId: owner, publicationId: pub._id, coverSku: variant },
      new Date(),
    );

    const change = await services.wishlist.add(owner, pub._id.toHexString());

    expect(change.removed).toEqual([specific._id.toHexString()]);
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });

  it("dá wish_cover_owned se o usuário tem alguma capa da Publication", async () => {
    const pub = await repos.publications.create(publication());
    await services.collection.add(owner, pub._id.toHexString());

    await expect(
      services.wishlist.add(owner, pub._id.toHexString()),
    ).rejects.toMatchObject({ code: "wish_cover_owned", status: 409 });
    expect(await wishes(owner, pub._id)).toEqual([]);
  });

  it("a capa de outro usuário não impede o desejo", async () => {
    const other = (
      await repos.users.create({
        email: "outra@example.com",
        status: "active",
        role: "member",
        googleId: null,
        name: "Outra",
        avatarUrl: null,
        lastAttemptAt: null,
      })
    )._id;
    const pub = await repos.publications.create(publication());
    await services.collection.add(other, pub._id.toHexString());

    const change = await services.wishlist.add(owner, pub._id.toHexString());

    expect(change.added).toHaveLength(1);
  });

  it.each([
    ["inválido", () => "nao-existe"],
    ["inexistente", () => "000000000000000000000000"],
  ])("dá publication_not_found para id %s", async (_, id) => {
    await expect(services.wishlist.add(owner, id())).rejects.toMatchObject({
      code: "publication_not_found",
    });
  });

  it("dá publication_not_found para Publication apagada", async () => {
    const pub = await repos.publications.create(publication());
    await repos.publications.softDelete(pub._id);

    await expect(
      services.wishlist.add(owner, pub._id.toHexString()),
    ).rejects.toMatchObject({ code: "publication_not_found" });
  });
});

describe("add com capa", () => {
  it('é uma capa específica, e troca o "qualquer capa", que vai em removed', async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const variant = pub.variants[0]?.sku ?? "";
    const any = await services.wishlist.add(owner, id);

    const change = await services.wishlist.add(owner, id, variant);

    expect(change.added).toHaveLength(1);
    expect(change.removed).toEqual(any.added);
    expect(await wishes(owner, pub._id)).toEqual([variant]);
  });

  it("várias capas específicas convivem, e repetir não muda nada", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const variant = pub.variants[0]?.sku ?? "";
    await services.wishlist.add(owner, id, pub.source.sku);
    await services.wishlist.add(owner, id, variant);

    const again = await services.wishlist.add(owner, id, variant);

    expect(again).toEqual({ added: [], removed: [] });
    expect((await wishes(owner, pub._id)).sort()).toEqual(
      [pub.source.sku, variant].sort(),
    );
  });

  it("dá wish_cover_owned para a capa que o usuário tem, mas outra capa da mesma Publication pode", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const variant = pub.variants[0]?.sku ?? "";
    await services.collection.add(owner, id);

    await expect(
      services.wishlist.add(owner, id, pub.source.sku),
    ).rejects.toMatchObject({ code: "wish_cover_owned", status: 409 });
    const change = await services.wishlist.add(owner, id, variant);

    expect(change.added).toHaveLength(1);
    expect(await wishes(owner, pub._id)).toEqual([variant]);
  });

  it("dá cover_not_found para um SKU que não é capa da Publication", async () => {
    const [pub, outra] = await repos.publications.createMany([
      publication(),
      publication(),
    ]);
    if (!pub || !outra) throw new Error("seed");

    await expect(
      services.wishlist.add(owner, pub._id.toHexString(), outra.source.sku),
    ).rejects.toMatchObject({ code: "cover_not_found", status: 404 });
    expect(await wishes(owner, pub._id)).toEqual([]);
  });
});

describe("remove com capa", () => {
  it("tira só aquele desejo, e tirar a última capa específica tira a Publication da Wishlist", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const variant = pub.variants[0]?.sku ?? "";
    await services.wishlist.add(owner, id, pub.source.sku);
    await services.wishlist.add(owner, id, variant);

    const first = await services.wishlist.remove(owner, id, variant);

    expect(first.removed).toHaveLength(1);
    expect(await wishes(owner, pub._id)).toEqual([pub.source.sku]);

    await services.wishlist.remove(owner, id, pub.source.sku);
    expect(await wishes(owner, pub._id)).toEqual([]);
    const { total } = await services.catalog.searchPublications(
      { scope: "wishlist", sort: "recent", page: 1 },
      owner,
    );
    expect(total).toBe(0);
  });
});

describe("remove", () => {
  it('sem capa tira todos os desejos da Publication, inclusive o "qualquer capa"', async () => {
    const pubs = await repos.publications.createMany([
      publication(),
      publication(),
    ]);
    const [withAny, withSpecific] = pubs;
    if (!withAny || !withSpecific) throw new Error("not seeded");
    await services.wishlist.add(owner, withAny._id.toHexString());
    await repos.wishlistItems.mark(
      {
        userId: owner,
        publicationId: withSpecific._id,
        coverSku: withSpecific.source.sku,
      },
      new Date(),
    );

    const any = await services.wishlist.remove(
      owner,
      withAny._id.toHexString(),
    );
    const specific = await services.wishlist.remove(
      owner,
      withSpecific._id.toHexString(),
    );

    expect(any.removed).toHaveLength(1);
    expect(specific.removed).toHaveLength(1);
    expect(await wishes(owner, withAny._id)).toEqual([]);
    expect(await wishes(owner, withSpecific._id)).toEqual([]);
  });

  it("tirar o que não existe devolve a mudança vazia", async () => {
    const pub = await repos.publications.create(publication());

    for (const id of [pub._id.toHexString(), "nao-existe"]) {
      expect(await services.wishlist.remove(owner, id)).toEqual({
        added: [],
        removed: [],
      });
    }
  });

  it("querer de novo depois de tirar restaura o mesmo desejo", async () => {
    const pub = await repos.publications.create(publication());
    const first = await services.wishlist.add(owner, pub._id.toHexString());
    await services.wishlist.remove(owner, pub._id.toHexString());

    const again = await services.wishlist.add(owner, pub._id.toHexString());

    expect(again.added).toEqual(first.added);
  });
});

describe("undo", () => {
  /** Quer uma capa específica (o service ainda só quer "qualquer capa"). */
  const wishCover = (pub: { _id: ObjectId }, coverSku: string) =>
    repos.wishlistItems.mark(
      { userId: owner, publicationId: pub._id, coverSku },
      new Date(),
    );

  it("de um remove devolve os desejos, e devolve a mudança que fez", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.wishlist.add(owner, id);
    const removal = await services.wishlist.remove(owner, id);

    const change = await services.wishlist.undo(owner, removal);

    expect(change).toEqual({ added: removal.removed, removed: [] });
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });

  it('de um add tira o "qualquer capa" e devolve as capas específicas que ele trocou', async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    await wishCover(pub, variant);
    const addition = await services.wishlist.add(owner, pub._id.toHexString());

    const change = await services.wishlist.undo(owner, addition);

    expect(change).toEqual({
      added: addition.removed,
      removed: addition.added,
    });
    expect(await wishes(owner, pub._id)).toEqual([variant]);
  });

  it("não devolve o desejo de uma Publication que o usuário passou a ter", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.wishlist.add(owner, id);
    const removal = await services.wishlist.remove(owner, id);
    await services.collection.add(owner, id);

    const change = await services.wishlist.undo(owner, removal);

    expect(change).toEqual({ added: [], removed: [] });
    expect(await wishes(owner, pub._id)).toEqual([]);
  });

  it('não devolve uma capa específica se o "qualquer capa" voltou a valer', async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    const { item } = await wishCover(pub, variant);
    const removal = await services.wishlist.remove(
      owner,
      pub._id.toHexString(),
    );
    expect(removal.removed).toEqual([item._id.toHexString()]);
    await services.wishlist.add(owner, pub._id.toHexString());

    const change = await services.wishlist.undo(owner, removal);

    expect(change).toEqual({ added: [], removed: [] });
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });

  it("ignora ids de outro usuário, inválidos ou já desfeitos", async () => {
    const other = (
      await repos.users.create({
        email: "outra@example.com",
        status: "active",
        role: "member",
        googleId: null,
        name: "Outra",
        avatarUrl: null,
        lastAttemptAt: null,
      })
    )._id;
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.wishlist.add(other, id);
    const hers = await services.wishlist.remove(other, id);
    await services.wishlist.add(owner, id);
    const mine = await services.wishlist.remove(owner, id);
    await services.wishlist.undo(owner, mine);

    const change = await services.wishlist.undo(owner, {
      added: ["nao-e-um-id"],
      removed: [...hers.removed, ...mine.removed, "nao-e-um-id"],
    });

    expect(change).toEqual({ added: [], removed: [] });
    expect(await wishes(other, pub._id)).toEqual([]);
    expect(await wishes(owner, pub._id)).toEqual([null]);
  });
});
