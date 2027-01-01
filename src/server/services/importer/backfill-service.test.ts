import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import { BackfillService } from "@/server/services/importer/backfill-service";
import { ImporterService } from "@/server/services/importer/importer-service";

/** Fonte falsa: devolve, pelo SKU, os registros escritos à mão em cada teste. */
class FakeImporterService extends ImporterService {
  readonly source = "fake";
  records: Record<string, unknown>[] = [];
  /** Os SKUs pedidos em cada busca. */
  readonly requested: string[][] = [];

  canHandle(url: URL) {
    return url.hostname === "fake.test";
  }

  protected async fetchRecords() {
    return this.records;
  }

  protected async fetchProducts(skus: string[]) {
    this.requested.push(skus);
    return this.records.filter((record) => skus.includes(String(record.sku)));
  }
}

/** As importações destes testes não acompanham coleções. */
const NO_FOLLOWS = { wishNewPublications: async () => {} };

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let importer: FakeImporterService;
let backfill: BackfillService;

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
  importer = new FakeImporterService({ ...repos, follows: NO_FOLLOWS });
  backfill = new BackfillService({
    publications: repos.publications,
    importers: [importer],
  });
});

/** Uma Publication gravada da fonte falsa, como a importação a deixaria. */
function publication(overrides: Partial<NewPublication> = {}): NewPublication {
  return {
    source: {
      name: "fake",
      code: "ABC006",
      sku: "ABC006",
      kind: "regular",
      url: "https://fake.test/abc006",
    },
    publisherCollection: { code: "ABC", name: "Herói Exemplo", number: "6" },
    isbn: "9780000000006",
    title: "Herói Exemplo",
    pages: 48,
    binding: "Canoa",
    releaseDate: null,
    authors: [],
    editorial: "DC Comics",
    isPreSale: false,
    coverUrl: null,
    variants: [],
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: true,
    missingFields: ["releaseDate", "authors", "coverUrl"],
    ...overrides,
  };
}

/** O registro que a fonte falsa devolve agora para o produto. */
function record(overrides: Record<string, unknown> = {}) {
  return {
    sku: "ABC006",
    code: "ABC006",
    kind: "regular",
    url: "https://fake.test/abc006",
    title: "Herói Exemplo",
    ...overrides,
  };
}

describe("BackfillService.backfill", () => {
  it("completa só os campos que faltavam, sem sobrescrever os que a Publication já tem", async () => {
    const saved = await repos.publications.create(publication());
    importer.records = [
      record({
        releaseDate: "2026-07-10",
        authors: ["Fulana de Tal", "Beltrano"],
        coverUrl: "https://cdn.fake.test/capa.webp",
        // a fonte traz outros valores para o que já existe: ficam os atuais
        pages: 52,
        binding: "Capa dura",
        isbn: "9789999999999",
      }),
    ];

    const result = await backfill.backfill(saved._id.toHexString());

    expect(result).toEqual({
      filled: ["releaseDate", "authors", "coverUrl"],
      variantCovers: 0,
      missingFields: [],
    });
    const after = await repos.publications.findById(saved._id);
    expect(after).toMatchObject({
      releaseDate: "2026-07-10",
      authors: ["Fulana de Tal", "Beltrano"],
      coverUrl: "https://cdn.fake.test/capa.webp",
      pages: 48,
      binding: "Canoa",
      isbn: "9780000000006",
      missingFields: [],
    });
  });

  it("com o conteúdo original recuperado, grava as Issues e recalcula o pendente", async () => {
    const saved = await repos.publications.create(
      publication({ missingFields: ["originalContent"] }),
    );
    importer.records = [
      record({
        originalContentHtml: "<p><i>Example Hero (2024) 11-12</i></p>",
      }),
    ];

    const result = await backfill.backfill(saved._id.toHexString());

    expect(result.filled).toEqual(["originalContent"]);
    const after = await repos.publications.findById(saved._id);
    expect(after?.originalContent).toEqual({
      text: "Example Hero (2024) 11-12",
      unparsed: [],
    });
    expect(
      after?.contents.map((issue) => `${issue.series.title} #${issue.number}`),
    ).toEqual(["Example Hero #11", "Example Hero #12"]);
    expect(after?.pending).toBe(false);
    expect(after?.missingFields).toEqual([]);
    const issues = await repos.issues.find({});
    expect(issues.map((issue) => issue.number).sort()).toEqual(["11", "12"]);
  });

  it("completa as capas das Variants que estavam sem capa, sem mexer nas outras", async () => {
    const saved = await repos.publications.create(
      publication({
        missingFields: [],
        variants: [
          { sku: "ABC006V", coverUrl: null },
          { sku: "ABC006V2", coverUrl: "https://cdn.fake.test/v2.webp" },
        ],
      }),
    );
    importer.records = [
      record({
        sku: "ABC006V",
        kind: "variant",
        coverUrl: "https://cdn.fake.test/v1.webp",
      }),
      record({
        sku: "ABC006V2",
        kind: "variant",
        coverUrl: "https://cdn.fake.test/outra.webp",
      }),
    ];

    const result = await backfill.backfill(saved._id.toHexString());

    expect(importer.requested).toEqual([["ABC006V"]]);
    expect(result).toEqual({ filled: [], variantCovers: 1, missingFields: [] });
    const after = await repos.publications.findById(saved._id);
    expect(after?.variants).toEqual([
      { sku: "ABC006V", coverUrl: "https://cdn.fake.test/v1.webp" },
      { sku: "ABC006V2", coverUrl: "https://cdn.fake.test/v2.webp" },
    ]);
  });

  it("não muda a Publication quando a fonte também não tem o que falta", async () => {
    const saved = await repos.publications.create(publication());
    importer.records = [
      record({ missingFields: ["releaseDate", "authors", "coverUrl"] }),
    ];

    const result = await backfill.backfill(saved._id.toHexString());

    expect(result).toEqual({
      filled: [],
      variantCovers: 0,
      missingFields: ["releaseDate", "authors", "coverUrl"],
    });
    const after = await repos.publications.findById(saved._id);
    expect(after?.updatedAt).toEqual(saved.updatedAt);
  });

  it("não busca nada numa Publication completa", async () => {
    const saved = await repos.publications.create(
      publication({ missingFields: [] }),
    );

    const result = await backfill.backfill(saved._id.toHexString());

    expect(importer.requested).toEqual([]);
    expect(result).toEqual({ filled: [], variantCovers: 0, missingFields: [] });
  });

  it("responde publication_not_found para um id inválido, inexistente ou apagado", async () => {
    const deleted = await repos.publications.create(publication());
    await repos.publications.softDelete(deleted._id);

    for (const id of [
      "nao-existe",
      "000000000000000000000000",
      deleted._id.toHexString(),
    ]) {
      await expect(backfill.backfill(id)).rejects.toMatchObject({
        code: "publication_not_found",
        status: 404,
      });
    }
  });

  it("recusa uma Publication de uma fonte sem importador", async () => {
    const base = publication();
    const saved = await repos.publications.create({
      ...base,
      source: { ...base.source, name: "outra" },
    });

    await expect(
      backfill.backfill(saved._id.toHexString()),
    ).rejects.toMatchObject({ code: "backfill_source_unsupported" });
  });
});
