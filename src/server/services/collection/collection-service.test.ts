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

  it("com a capa de uma Variant marca a Variant; a principal e a Variant são dois itens", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const variant = pub.variants[0]?.sku ?? "";

    const main = await services.collection.add(owner, id);
    const other = await services.collection.add(owner, id, variant);

    expect(main.added).toHaveLength(1);
    expect(other.added).toHaveLength(1);
    expect(other.added).not.toEqual(main.added);
    expect(await ownedCovers(owner, pub._id)).toEqual(
      [pub.source.sku, variant].sort(),
    );
  });

  it("dá cover_not_found para um SKU que não é capa da Publication", async () => {
    const [pub, outra] = await repos.publications.createMany([
      publication(),
      publication(),
    ]);
    if (!pub || !outra) throw new Error("seed");

    await expect(
      services.collection.add(owner, pub._id.toHexString(), outra.source.sku),
    ).rejects.toMatchObject({ code: "cover_not_found" });
    expect(await ownedCovers(owner, pub._id)).toEqual([]);
  });

  it("depois da assunção pela capa principal, o item da Variant antiga continua na mesma capa", async () => {
    // só a Variant foi importada: o SKU dela fica como `source.sku`
    const pub = await repos.publications.create(publication({ variants: [] }));
    const id = pub._id.toHexString();
    const variantSku = pub.source.sku;
    await services.collection.add(owner, id);

    // a capa principal chega e assume a Publication; a Variant vai para `variants`
    await repos.publications.update(pub._id, {
      source: { ...pub.source, sku: `${variantSku}P` },
      variants: [{ sku: variantSku, coverUrl: null }],
    });

    const detail = await services.catalog.getPublication(id, owner);
    expect(detail?.mainCoverSku).toBe(`${variantSku}P`);
    expect(detail?.ownedCovers).toEqual([variantSku]);
    await services.collection.remove(owner, id, variantSku);
    expect(await ownedCovers(owner, pub._id)).toEqual([]);
  });
});

describe("add, a caminho (On Order)", () => {
  /** O `onOrder` de cada capa que o usuário tem da Publication, por SKU. */
  async function onOrderOf(userId: ObjectId, publicationId: ObjectId) {
    const items = await repos.collectionItems.find({ userId, publicationId });
    return Object.fromEntries(
      items.map((item) => [item.coverSku, item.onOrder]),
    );
  }

  it("sem pedir, marca Tenho", async () => {
    const pub = await repos.publications.create(publication());

    await services.collection.add(owner, pub._id.toHexString());

    expect(await onOrderOf(owner, pub._id)).toEqual({
      [pub.source.sku]: false,
    });
  });

  it("pedindo, marca a caminho", async () => {
    const pub = await repos.publications.create(publication());

    await services.collection.add(owner, pub._id.toHexString(), null, true);

    expect(await onOrderOf(owner, pub._id)).toEqual({ [pub.source.sku]: true });
  });

  it("numa pré-venda, marca a caminho mesmo sem pedir", async () => {
    const pub = await repos.publications.create(
      publication({ isPreSale: true }),
    );

    await services.collection.add(owner, pub._id.toHexString());

    expect(await onOrderOf(owner, pub._id)).toEqual({ [pub.source.sku]: true });
  });

  it("um item já ativo não muda de estado", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);

    const change = await services.collection.add(owner, id, null, true);

    expect(change.added).toEqual([]);
    expect(await onOrderOf(owner, pub._id)).toEqual({
      [pub.source.sku]: false,
    });
  });

  it("um item tirado volta com o estado da nova marcação", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);
    await services.collection.remove(owner, id);

    await services.collection.add(owner, id, null, true);

    expect(await onOrderOf(owner, pub._id)).toEqual({ [pub.source.sku]: true });
  });

  it("marcar a caminho uma capa desejada tira o desejo", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.wishlist.add(owner, id, null);

    const change = await services.collection.add(owner, id, null, true);

    expect(change.removedWishes).toHaveLength(1);
    expect(await repos.wishlistItems.count({ userId: owner })).toBe(0);
  });

  it("um item gravado antes do campo existir conta como Tenho e volta a funcionar no desfazer", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);
    await db
      .collection("collection_items")
      .updateMany({}, { $unset: { onOrder: "" } });
    const removed = await services.collection.remove(owner, id);

    await services.collection.undo(owner, removed);

    const detail = await services.catalog.getPublication(id, owner);
    expect(detail?.ownedCovers).toEqual([pub.source.sku]);
    expect(detail?.onOrderCovers).toEqual([]);
  });
});

describe("setOnOrder (Chegou e a troca entre Tenho e A caminho)", () => {
  /** O item da capa principal, com o `onOrder` e o `addedAt` gravados. */
  async function mainItem(pub: { _id: ObjectId; source: { sku: string } }) {
    return repos.collectionItems.findOne({
      userId: owner,
      publicationId: pub._id,
      coverSku: pub.source.sku,
    });
  }

  it("muda o estado e devolve o anterior; repetir com o anterior desfaz", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id, null, true);

    const arrived = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      false,
    );

    expect(arrived).toEqual({ previous: true });
    expect((await mainItem(pub))?.onOrder).toBe(false);

    const undone = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      true,
    );

    expect(undone).toEqual({ previous: false });
    expect((await mainItem(pub))?.onOrder).toBe(true);
  });

  it("não mexe no addedAt: a ordem de adicionadas por último continua", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id, null, true);
    const addedAt = (await mainItem(pub))?.addedAt;

    await services.collection.setOnOrder(owner, id, pub.source.sku, false);

    expect((await mainItem(pub))?.addedAt).toEqual(addedAt);
  });

  it("num item que saiu da coleção, devolve previous null e não muda nada", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id, null, true);
    await services.collection.remove(owner, id);

    const change = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      false,
    );

    expect(change).toEqual({ previous: null });
    const item = await repos.collectionItems.findOne(
      { userId: owner, publicationId: pub._id },
      { withDeleted: true },
    );
    expect(item?.deletedAt).not.toBeNull();
    expect(item?.onOrder).toBe(true);
  });

  it("numa capa que o usuário não tem ou num id inválido, devolve previous null", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);

    expect(
      await services.collection.setOnOrder(
        owner,
        id,
        `${pub.source.sku}V`,
        true,
      ),
    ).toEqual({ previous: null });
    expect(
      await services.collection.setOnOrder(
        owner,
        "nao-e-id",
        pub.source.sku,
        true,
      ),
    ).toEqual({ previous: null });
    expect(await repos.collectionItems.count({ onOrder: true })).toBe(0);
  });

  it("não mexe no item de outro usuário", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const other = (
      await repos.users.create({
        email: "outra@example.com",
        status: "active",
        role: "member",
        googleId: "g-outra",
        name: "Outra",
        avatarUrl: null,
        lastAttemptAt: null,
      })
    )._id;
    await services.collection.add(other, id, null, true);

    const change = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      false,
    );

    expect(change).toEqual({ previous: null });
    expect(await repos.collectionItems.count({ onOrder: true })).toBe(1);
  });

  it("pedir o estado que o item já tem não muda nada e devolve o mesmo", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);

    const change = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      false,
    );

    expect(change).toEqual({ previous: false });
    expect((await mainItem(pub))?.onOrder).toBe(false);
  });

  it("um item gravado antes do campo existir conta como Tenho: previous false", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);
    await db
      .collection("collection_items")
      .updateMany({}, { $unset: { onOrder: "" } });

    const change = await services.collection.setOnOrder(
      owner,
      id,
      pub.source.sku,
      true,
    );

    expect(change).toEqual({ previous: false });
    const detail = await services.catalog.getPublication(id, owner);
    expect(detail?.onOrderCovers).toEqual([pub.source.sku]);
  });
});

describe("add, com o item tirado antes", () => {
  it("restaura o mesmo documento, com addedAt novo", async () => {
    const times = [new Date("2026-01-01"), new Date("2026-02-01")];
    services.collection = new CollectionService({
      publications: repos.publications,
      collectionItems: repos.collectionItems,
      wishlistItems: repos.wishlistItems,
      wishlist: services.wishlist,
      followedCollections: repos.followedCollections,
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

describe("undo", () => {
  /** Os itens ativos do usuário na Publication, por SKU, com o `addedAt`. */
  async function activeItems(userId: ObjectId, publicationId: ObjectId) {
    const items = await repos.collectionItems.find({ userId, publicationId });
    return items
      .map(({ coverSku, addedAt }) => ({ coverSku, addedAt }))
      .sort((a, b) => a.coverSku.localeCompare(b.coverSku));
  }

  it("de um remove devolve todas as capas com o addedAt antigo, e devolve a mudança que fez", async () => {
    const pub = await repos.publications.create(publication());
    const variant = pub.variants[0]?.sku ?? "";
    const marks = [
      { coverSku: pub.source.sku, addedAt: new Date("2026-03-01") },
      { coverSku: variant, addedAt: new Date("2026-03-02") },
    ];
    for (const { coverSku, addedAt } of marks) {
      await repos.collectionItems.mark(
        { userId: owner, publicationId: pub._id, coverSku },
        addedAt,
      );
    }
    const removal = await services.collection.remove(
      owner,
      pub._id.toHexString(),
    );

    const change = await services.collection.undo(owner, removal);

    expect(await activeItems(owner, pub._id)).toEqual(
      [...marks].sort((a, b) => a.coverSku.localeCompare(b.coverSku)),
    );
    expect(change).toEqual({
      added: removal.removed,
      removed: [],
      removedWishes: [],
    });
  });

  it("de um add tira o item, e desfazer o desfazer o devolve", async () => {
    const pub = await repos.publications.create(publication());
    const addition = await services.collection.add(
      owner,
      pub._id.toHexString(),
    );

    const undone = await services.collection.undo(owner, addition);

    expect(undone.removed).toEqual(addition.added);
    expect(await ownedCovers(owner, pub._id)).toEqual([]);

    await services.collection.undo(owner, undone);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });

  it("tira o desejo que a capa devolvida atende, como o add", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.collection.add(owner, id);
    const removal = await services.collection.remove(owner, id);
    const wish = await services.wishlist.add(owner, id);

    const change = await services.collection.undo(owner, removal);

    expect(change.removedWishes).toEqual(wish.added);
    expect(await repos.wishlistItems.activeOf(owner, pub._id)).toEqual([]);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });

  it('de um "comprei" tira o item e devolve o desejo', async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    const wish = await services.wishlist.add(owner, id);
    const purchase = await services.collection.add(owner, id);
    expect(purchase.removedWishes).toEqual(wish.added);

    const change = await services.collection.undo(owner, purchase);

    expect(change.removed).toEqual(purchase.added);
    expect(await ownedCovers(owner, pub._id)).toEqual([]);
    expect(
      (await repos.wishlistItems.activeOf(owner, pub._id)).map(
        (item) => item.coverSku,
      ),
    ).toEqual([null]);
  });

  it("não devolve o desejo se o usuário continua com outra capa da Publication", async () => {
    const pub = await repos.publications.create(publication());
    const id = pub._id.toHexString();
    await services.wishlist.add(owner, id);
    const purchase = await services.collection.add(owner, id);
    await repos.collectionItems.mark(
      { userId: owner, publicationId: pub._id, coverSku: `${pub.source.sku}V` },
      new Date(),
    );

    await services.collection.undo(owner, purchase);

    expect(await ownedCovers(owner, pub._id)).toEqual([`${pub.source.sku}V`]);
    expect(await repos.wishlistItems.activeOf(owner, pub._id)).toEqual([]);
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
    await services.collection.add(other, id);
    const hers = await services.collection.remove(other, id);
    await services.collection.add(owner, id);
    const mine = await services.collection.remove(owner, id);
    await services.collection.undo(owner, mine);

    const change = await services.collection.undo(owner, {
      added: ["nao-e-um-id"],
      removed: [...hers.removed, ...mine.removed, "nao-e-um-id"],
      removedWishes: [],
    });

    expect(change).toEqual({ added: [], removed: [], removedWishes: [] });
    expect(await ownedCovers(other, pub._id)).toEqual([]);
    expect(await ownedCovers(owner, pub._id)).toEqual([pub.source.sku]);
  });
});

describe("sugestão de acompanhar (suggestFollow)", () => {
  const SAGA = { code: "SAGA", name: "A Saga Inventada" };

  /** Publications da Saga, com os números dados (`null`: sem número). */
  async function saga(...numbers: (string | null)[]) {
    const created = [];
    for (const number of numbers) {
      created.push(
        await repos.publications.create(
          publication({ publisherCollection: { ...SAGA, number } }),
        ),
      );
    }
    return created;
  }

  const hex = (pub: { _id: ObjectId } | undefined) =>
    pub?._id.toHexString() ?? "";

  it("add sugere ao marcar a segunda Publication da coleção, por qualquer capa", async () => {
    const [n1, n2] = await saga("1", "2");

    const first = await services.collection.add(owner, hex(n1));
    const second = await services.collection.add(
      owner,
      hex(n2),
      n2?.variants[0]?.sku,
      true,
    );

    expect(first.suggestFollow).toBeUndefined();
    expect(second.suggestFollow).toEqual(SAGA);
  });

  it("duas capas da mesma Publication não contam como duas Publications", async () => {
    const [n1] = await saga("1", "2");
    await services.collection.add(owner, hex(n1));

    const change = await services.collection.add(
      owner,
      hex(n1),
      n1?.variants[0]?.sku,
    );

    expect(change.suggestFollow).toBeUndefined();
  });

  it("add não sugere numa coleção acompanhada", async () => {
    const [n1, n2] = await saga("1", "2");
    await services.collection.add(owner, hex(n1));
    await services.follows.follow(owner, "SAGA", "next");

    const change = await services.collection.add(owner, hex(n2));

    expect(change.suggestFollow).toBeUndefined();
  });

  it("add não sugere numa coleção sem número", async () => {
    const [a, b] = await saga(null, null);
    await services.collection.add(owner, hex(a));

    const change = await services.collection.add(owner, hex(b));

    expect(change.suggestFollow).toBeUndefined();
  });

  it("add não sugere numa Publication sem coleção", async () => {
    const single = await repos.publications.create(publication());
    const other = await repos.publications.create(publication());
    await services.collection.add(owner, hex(single));

    expect(
      (await services.collection.add(owner, hex(other))).suggestFollow,
    ).toBeUndefined();
  });

  it("setOnOrder sugere ao marcar a chegada ou a caminho, e não com previous null", async () => {
    const [n1, n2, n3] = await saga("1", "2", "3");
    await services.collection.add(owner, hex(n1));
    await services.collection.add(owner, hex(n2), null, true);
    const sku2 = n2?.source.sku ?? "";

    const arrived = await services.collection.setOnOrder(
      owner,
      hex(n2),
      sku2,
      false,
    );
    const onOrder = await services.collection.setOnOrder(
      owner,
      hex(n2),
      sku2,
      true,
    );
    const gone = await services.collection.setOnOrder(
      owner,
      hex(n3),
      n3?.source.sku ?? "",
      false,
    );

    expect(arrived).toEqual({ previous: true, suggestFollow: SAGA });
    expect(onOrder).toEqual({ previous: false, suggestFollow: SAGA });
    expect(gone).toEqual({ previous: null });
  });

  it("setOnOrder não sugere numa coleção acompanhada", async () => {
    const [n1, n2] = await saga("1", "2");
    await services.collection.add(owner, hex(n1));
    await services.collection.add(owner, hex(n2), null, true);
    await services.follows.follow(owner, "SAGA", "all");

    const change = await services.collection.setOnOrder(
      owner,
      hex(n2),
      n2?.source.sku ?? "",
      false,
    );

    expect(change).toEqual({ previous: true });
  });
});
