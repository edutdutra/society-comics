import type { Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import { createServices, type Services } from "@/server/services";
import { CollectionService } from "@/server/services/collection/collection-service";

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
  const code = `COL${String(nextCode++).padStart(3, "0")}`;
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

/** As capas que o usuário tem da Publication, pelo SKU. */
async function ownedCovers(userId: ObjectId, publicationId: ObjectId) {
  const items = await repos.collectionItems.find({ userId, publicationId });
  return items.map((item) => item.coverSku).sort();
}

describe("add", () => {
  it("sem capa marca a capa principal", async () => {
    const pub = await repos.publications.create(publication());

    const change = await services.collection.add(owner, pub._id.toHexString());

    expect(change.added).toHaveLength(1);
    expect(change.removed).toEqual([]);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });

  it("marcar de novo não cria outro item", async () => {
    const pub = await repos.publications.create(publication());
    await services.collection.add(owner, pub._id.toHexString());

    const change = await services.collection.add(owner, pub._id.toHexString());

    expect(change.added).toEqual([]);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });
});

describe("add, com o item tirado antes", () => {
  it("restaura o mesmo documento, com addedAt novo", async () => {
    const times = [new Date("2026-01-01"), new Date("2026-02-01")];
    services.collection = new CollectionService({
      publications: repos.publications,
      collectionItems: repos.collectionItems,
      wishlistItems: repos.wishlistItems,
      now: () => times.shift() ?? new Date(),
    });
    const pub = await repos.publications.create(publication());
    const first = await services.collection.add(owner, pub._id.toHexString());
    await services.collection.remove(owner, pub._id.toHexString());

    const again = await services.collection.add(owner, pub._id.toHexString());

    expect(again.added).toEqual(first.added);
    const [item] = await repos.collectionItems.find({ userId: owner });
    expect(item?.addedAt).toEqual(new Date("2026-02-01"));
  });
});

describe("add, com a Publication que não existe", () => {
  it.each([
    ["inválido", () => "nao-existe"],
    ["inexistente", () => "000000000000000000000000"],
  ])("dá publication_not_found para id %s", async (_, id) => {
    await expect(services.collection.add(owner, id())).rejects.toMatchObject({
      code: "publication_not_found",
    });
  });

  it("dá publication_not_found para Publication apagada", async () => {
    const pub = await repos.publications.create(publication());
    await repos.publications.softDelete(pub._id);

    await expect(
      services.collection.add(owner, pub._id.toHexString()),
    ).rejects.toMatchObject({ code: "publication_not_found" });
  });
});

describe("remove", () => {
  it("sem capa tira todas as capas da Publication", async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    await services.collection.add(owner, pub._id.toHexString());
    await repos.collectionItems.mark(
      { userId: owner, publicationId: pub._id, coverSku: variant },
      new Date(),
    );

    const change = await services.collection.remove(
      owner,
      pub._id.toHexString(),
    );

    expect(change.removed).toHaveLength(2);
    expect(await ownedCovers(owner, pub._id)).toEqual([]);
  });

  it("com capa tira só aquela", async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    await services.collection.add(owner, pub._id.toHexString());
    await repos.collectionItems.mark(
      { userId: owner, publicationId: pub._id, coverSku: variant },
      new Date(),
    );

    const change = await services.collection.remove(
      owner,
      pub._id.toHexString(),
      variant,
    );

    expect(change.removed).toHaveLength(1);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });

  it("tirar o que não existe devolve a mudança vazia", async () => {
    const pub = await repos.publications.create(publication());

    for (const id of [pub._id.toHexString(), "nao-existe"]) {
      expect(await services.collection.remove(owner, id)).toEqual({
        added: [],
        removed: [],
        removedWishes: [],
      });
    }
  });

  it("não mexe nos itens de outro usuário", async () => {
    const other = (await repos.users.create({ isOwner: false, name: "Outra" }))
      ._id;
    const pub = await repos.publications.create(publication());
    await services.collection.add(other, pub._id.toHexString());

    await services.collection.remove(owner, pub._id.toHexString());

    expect(await ownedCovers(other, pub._id)).toEqual([pub.source.sku]);
  });
});

describe("add ao mesmo tempo", () => {
  it("duas marcações da mesma capa tirada não falham, e só uma conta como entrada", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);
    await services.collection.remove(owner, id);

    const changes = await Promise.all([
      services.collection.add(owner, id),
      services.collection.add(owner, id),
    ]);

    expect(changes.flatMap((change) => change.added)).toHaveLength(1);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });
});

describe("users.ownerId", () => {
  it("devolve sempre o mesmo dono, e um dono apagado volta", async () => {
    await repos.users.softDelete(owner);

    expect(await services.users.ownerId()).toEqual(owner);
    expect(await services.users.ownerId()).toEqual(owner);
  });
});

describe("add tira os desejos que a capa atende", () => {
  /** Os desejos ativos do usuário na Publication, pelo SKU (`null` é "qualquer capa"). */
  async function wishes(userId: ObjectId, publicationId: ObjectId) {
    const items = await repos.wishlistItems.find({ userId, publicationId });
    return items.map((item) => item.coverSku);
  }

  it('tira o desejo "qualquer capa" e o daquela capa, devolvidos em removedWishes', async () => {
    const pubs = await repos.publications.createMany([
      publication(),
      publication(),
    ]);
    const [anyCover, sameCover] = pubs;
    if (!anyCover || !sameCover) throw new Error("not seeded");
    await services.wishlist.add(owner, anyCover._id.toHexString());
    const { item: wish } = await repos.wishlistItems.mark(
      {
        userId: owner,
        publicationId: sameCover._id,
        coverSku: sameCover.source.sku,
      },
      new Date(),
    );

    const fromAny = await services.collection.add(
      owner,
      anyCover._id.toHexString(),
    );
    const fromSame = await services.collection.add(
      owner,
      sameCover._id.toHexString(),
    );

    expect(fromAny.removedWishes).toHaveLength(1);
    expect(fromSame.removedWishes).toEqual([wish._id.toHexString()]);
    expect(await wishes(owner, anyCover._id)).toEqual([]);
    expect(await wishes(owner, sameCover._id)).toEqual([]);
  });

  it("mantém o desejo por outra capa", async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    await repos.wishlistItems.mark(
      { userId: owner, publicationId: pub._id, coverSku: variant },
      new Date(),
    );

    const change = await services.collection.add(owner, pub._id.toHexString());

    expect(change.removedWishes).toEqual([]);
    expect(await wishes(owner, pub._id)).toEqual([variant]);
  });
});
