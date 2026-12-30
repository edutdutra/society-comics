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
  owner = await services.users.ownerId();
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
    const other = (await repos.users.create({ isOwner: false, name: "Outra" }))
      ._id;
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
