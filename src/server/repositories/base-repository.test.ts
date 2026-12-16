import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { NotFoundError } from "@/server/errors";
import type { NewDocument } from "@/server/repositories/base-repository";
import { PublicationRepository } from "@/server/repositories/publication-repository";
import type { Publication } from "@/server/schemas/models/publication";

function publication(sku: string): NewDocument<Publication> {
  return {
    source: {
      name: "fake",
      sku,
      urlKey: sku.toLowerCase(),
      collection: null,
      collectionNumber: null,
    },
    isbn: null,
    title: `Batman ${sku}`,
    pages: null,
    binding: null,
    releaseDate: null,
    authors: [],
    editorial: null,
    isPreSale: false,
    coverUrl: null,
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: true,
    missingFields: [],
  };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5));

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let publications: PublicationRepository;

beforeAll(async () => {
  mongo = await startTestMongo();
  db = mongo.db;
});

afterAll(async () => {
  await mongo.stop();
});

beforeEach(async () => {
  await db.dropDatabase();
  publications = new PublicationRepository(db);
  await publications.ensureIndexes();
});

describe("BaseRepository", () => {
  it("preenche createdAt e updatedAt na criação e só avança updatedAt numa alteração", async () => {
    const created = await publications.create(publication("ABC001"));
    expect(created.createdAt).toBeInstanceOf(Date);
    expect(created.updatedAt).toEqual(created.createdAt);
    expect(created.deletedAt).toBeNull();

    await tick();
    const updated = await publications.update(created._id, {
      title: "Batman Vol. 1",
    });

    expect(updated.title).toBe("Batman Vol. 1");
    expect(updated.createdAt).toEqual(created.createdAt);
    expect(updated.updatedAt.getTime()).toBeGreaterThan(
      created.updatedAt.getTime(),
    );
  });

  it("esconde das leituras e das alterações um documento apagado", async () => {
    const kept = await publications.create(publication("ABC001"));
    const deleted = await publications.create(publication("ABC002"));

    await tick();
    const result = await publications.softDelete(deleted._id);
    expect(result.deletedAt).toBeInstanceOf(Date);
    expect(result.updatedAt).toEqual(result.deletedAt);

    expect(await publications.findById(deleted._id)).toBeNull();
    expect(await publications.find({})).toEqual([kept]);
    await expect(
      publications.update(deleted._id, { title: "outro" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(publications.softDelete(deleted._id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("devolve os apagados quando a leitura pede withDeleted", async () => {
    const kept = await publications.create(publication("ABC001"));
    const deleted = await publications.softDelete(
      (await publications.create(publication("ABC002")))._id,
    );

    expect(
      await publications.findById(deleted._id, { withDeleted: true }),
    ).toEqual(deleted);
    expect(
      await publications.find({}, { withDeleted: true, sort: { _id: 1 } }),
    ).toEqual([kept, deleted]);
  });

  it("upsert cria com os campos de controle e, na segunda vez, devolve o mesmo documento", async () => {
    const filter = { "source.name": "fake", "source.sku": "ABC001" };
    const first = await publications.upsert(filter, publication("ABC001"));
    const second = await publications.upsert(filter, publication("ABC001"));

    expect(first.createdAt).toBeInstanceOf(Date);
    expect(first.deletedAt).toBeNull();
    expect(second).toEqual(first);
  });

  it("conta um SKU apagado como já existente, para a importação não trazê-lo de volta", async () => {
    const deleted = await publications.create(publication("ABC001"));
    await publications.softDelete(deleted._id);

    expect(
      await publications.findExistingSkus("fake", ["ABC001", "ABC002"]),
    ).toEqual(new Set(["ABC001"]));
  });
});
