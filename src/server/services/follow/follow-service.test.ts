import type { Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { Publication } from "@/server/schemas/models/publication";
import { createServices, type Services } from "@/server/services";
import { FollowService } from "@/server/services/follow/follow-service";
import type { WishlistService } from "@/server/services/wishlist/wishlist-service";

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
      role: "member",
      googleId: "g-eu",
      name: "Eu",
      avatarUrl: null,
      lastAttemptAt: null,
    })
  )._id;
});

let nextCode = 1;

/** Uma Publication mínima, inventada, da Publisher Collection "A Saga Inventada" (código `SAGA`). */
function publication(
  number: string | null,
  overrides: Partial<NewPublication> = {},
): NewPublication {
  const code = `FLW${String(nextCode++).padStart(3, "0")}`;
  return {
    source: {
      name: "fake",
      code,
      sku: code,
      kind: "regular",
      url: `https://fake.test/${code.toLowerCase()}`,
    },
    publisherCollection: { code: "SAGA", name: "A Saga Inventada", number },
    isbn: null,
    title: `A Saga Inventada ${number ?? ""}`.trim(),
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

/** Cria as Publications da coleção com os números dados, na ordem. */
async function saga(...numbers: (string | null)[]): Promise<Publication[]> {
  return repos.publications.createMany(numbers.map((n) => publication(n)));
}

/** Os títulos das Publications que a pessoa deseja, em ordem. */
async function wishedTitles(userId: ObjectId): Promise<string[]> {
  const wishes = await repos.wishlistItems.find({ userId });
  const pubs = await repos.publications.find({
    _id: { $in: wishes.map((wish) => wish.publicationId) },
  });
  return pubs.map((pub) => pub.title).sort();
}

const id = (pub: Publication | undefined) => pub?._id.toHexString() ?? "";

describe("follow", () => {
  it('"all" deseja, por qualquer capa, as Publications da coleção que a pessoa não tem, nem a caminho, nem já deseja', async () => {
    const [n1, n2, n3, n4] = await saga("1", "2", "3", "4");
    await services.collection.add(owner, id(n1));
    await services.collection.add(owner, id(n2), null, true);
    // desejar uma variante já conta como desejar a Publication
    await services.wishlist.add(owner, id(n3), n3?.variants[0]?.sku);

    const result = await services.follows.follow(owner, "SAGA", "all");

    expect(result).toEqual({ wishesAdded: 1 });
    const wishes = await repos.wishlistItems.find({ userId: owner });
    const anyCover = wishes.filter((wish) => wish.coverSku === null);
    expect(anyCover.map((wish) => wish.publicationId)).toEqual([n4?._id]);
  });

  it('"all" não deseja uma Publication apagada do Catalog', async () => {
    const [, gone] = await saga("1", "2");
    if (gone) await repos.publications.softDelete(gone._id);

    const result = await services.follows.follow(owner, "SAGA", "all");

    expect(result).toEqual({ wishesAdded: 1 });
    expect(await wishedTitles(owner)).toEqual(["A Saga Inventada 1"]);
  });

  it('"next" deseja só acima do maior número que a pessoa tem, contando os a caminho', async () => {
    const [n1, , n3] = await saga("1", "2", "3", "4", "5", null);
    await services.collection.add(owner, id(n1));
    await services.collection.add(owner, id(n3), null, true);

    const result = await services.follows.follow(owner, "SAGA", "next");

    expect(result).toEqual({ wishesAdded: 2 });
    expect(await wishedTitles(owner)).toEqual([
      "A Saga Inventada 4",
      "A Saga Inventada 5",
    ]);
  });

  it('"next" sem nenhum número da coleção vale como "all"', async () => {
    await saga("1", "2", null);

    const result = await services.follows.follow(owner, "SAGA", "next");

    expect(result).toEqual({ wishesAdded: 3 });
  });

  it("acompanhar de novo não muda nada e devolve wishesAdded 0", async () => {
    const [n1] = await saga("1", "2");
    await services.follows.follow(owner, "SAGA", "all");
    await services.wishlist.remove(owner, id(n1));

    const result = await services.follows.follow(owner, "SAGA", "all");

    expect(result).toEqual({ wishesAdded: 0 });
    expect(await wishedTitles(owner)).toEqual(["A Saga Inventada 2"]);
  });

  it("dá publisher_collection_not_found para um código que nenhuma Publication tem", async () => {
    const [gone] = await saga("1");
    if (gone) await repos.publications.softDelete(gone._id);

    await expect(
      services.follows.follow(owner, "SAGA", "all"),
    ).rejects.toMatchObject({
      code: "publisher_collection_not_found",
      status: 404,
    });
    await expect(
      services.follows.follow(owner, "NADA", "all"),
    ).rejects.toMatchObject({ code: "publisher_collection_not_found" });
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(false);
  });

  it('"next" numa coleção sem números dá validation_failed; "all" acompanha', async () => {
    await saga(null, "Especial");

    await expect(
      services.follows.follow(owner, "SAGA", "next"),
    ).rejects.toMatchObject({ code: "validation_failed", status: 400 });
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(false);

    const result = await services.follows.follow(owner, "SAGA", "all");
    expect(result).toEqual({ wishesAdded: 2 });
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(true);
  });
});

describe("unfollow", () => {
  it("deixa de acompanhar e mantém os desejos", async () => {
    await saga("1", "2");
    await services.follows.follow(owner, "SAGA", "all");

    const result = await services.follows.unfollow(owner, "SAGA");

    expect(result).toEqual({ ok: true });
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(false);
    expect(await wishedTitles(owner)).toEqual([
      "A Saga Inventada 1",
      "A Saga Inventada 2",
    ]);
  });

  it("deixar de acompanhar o que não acompanha não dá erro", async () => {
    await expect(services.follows.unfollow(owner, "SAGA")).resolves.toEqual({
      ok: true,
    });
  });

  it("acompanhar depois de deixar acompanha de novo e deseja o que falta", async () => {
    const [n1] = await saga("1", "2");
    await services.follows.follow(owner, "SAGA", "all");
    await services.follows.unfollow(owner, "SAGA");
    await services.wishlist.remove(owner, id(n1));

    const result = await services.follows.follow(owner, "SAGA", "all");

    expect(result).toEqual({ wishesAdded: 1 });
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(true);
  });
});

describe("followsAny", () => {
  it("vale quando o User acompanha alguma coleção, e não depois de deixar", async () => {
    await saga("1");
    expect(await services.follows.followsAny(owner)).toBe(false);

    await services.follows.follow(owner, "SAGA", "all");
    expect(await services.follows.followsAny(owner)).toBe(true);

    await services.follows.unfollow(owner, "SAGA");
    expect(await services.follows.followsAny(owner)).toBe(false);
  });
});

describe("isFollowing", () => {
  it("vale só para quem acompanha", async () => {
    await saga("1");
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
    await services.follows.follow(owner, "SAGA", "all");

    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(true);
    expect(await services.follows.isFollowing(other, "SAGA")).toBe(false);
  });
});

describe("falhas ao desejar", () => {
  /** Um FollowService cuja Wishlist falha para o User dado. */
  function failingFor(failing: ObjectId) {
    const wishlist = {
      add: (userId: ObjectId, publicationId: string) => {
        if (userId.equals(failing)) throw new Error("banco fora do ar");
        return services.wishlist.add(userId, publicationId);
      },
    } as WishlistService;
    return new FollowService({ ...repos, wishlist });
  }

  it("se um desejo falha, a coleção não fica acompanhada, e acompanhar de novo termina o trabalho", async () => {
    await saga("1", "2");

    await expect(
      failingFor(owner).follow(owner, "SAGA", "all"),
    ).rejects.toThrow("banco fora do ar");
    expect(await services.follows.isFollowing(owner, "SAGA")).toBe(false);

    expect(await services.follows.follow(owner, "SAGA", "all")).toEqual({
      wishesAdded: 2,
    });
  });

  it("numa Publication nova, a falha de um User não impede os desejos dos outros", async () => {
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
    await saga("1");
    await services.follows.follow(owner, "SAGA", "all");
    await services.follows.follow(other, "SAGA", "all");
    const created = await saga("2");

    await failingFor(owner).wishNewPublications(created);

    expect(await wishedTitles(other)).toEqual([
      "A Saga Inventada 1",
      "A Saga Inventada 2",
    ]);
    expect(await wishedTitles(owner)).toEqual(["A Saga Inventada 1"]);
  });
});
