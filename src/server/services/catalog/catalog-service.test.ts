import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewDocument } from "@/server/repositories/base-repository";
import type { Publication } from "@/server/schemas/models/publication";
import { createServices, type Services } from "@/server/services";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let catalog: Services["catalog"];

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
  ({ catalog } = await createServices(db));
});

let nextCode = 1;

/** Uma Publication mínima, inventada; cada uma com um código próprio. */
function publication(
  overrides: Partial<NewDocument<Publication>> = {},
): NewDocument<Publication> {
  const code = `TST${String(nextCode++).padStart(3, "0")}`;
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
    ...overrides,
  };
}

async function seed(...docs: NewDocument<Publication>[]) {
  return repos.publications.createMany(docs);
}

const titles = (page: { items: { title: string }[] }) =>
  page.items.map((item) => item.title);

describe("searchPublications", () => {
  describe("ordem recent", () => {
    it("põe a pré-venda no topo e a data vazia por último", async () => {
      await seed(
        publication({ title: "Sem data", releaseDate: null }),
        publication({ title: "Antiga", releaseDate: "2024-03-10" }),
        publication({
          title: "Pré-venda",
          releaseDate: "2027-02-01",
          isPreSale: true,
        }),
        publication({ title: "Recente", releaseDate: "2026-11-20" }),
      );

      const page = await catalog.searchPublications({
        sort: "recent",
        page: 1,
      });

      expect(titles(page)).toEqual([
        "Pré-venda",
        "Recente",
        "Antiga",
        "Sem data",
      ]);
    });

    it("põe no topo também a pré-venda sem data ou com a data já passada", async () => {
      await seed(
        publication({ title: "Recente", releaseDate: "2026-11-20" }),
        publication({
          title: "Pré-venda atrasada",
          releaseDate: "2025-05-01",
          isPreSale: true,
        }),
        publication({
          title: "Pré-venda sem data",
          releaseDate: null,
          isPreSale: true,
        }),
      );

      const page = await catalog.searchPublications({
        sort: "recent",
        page: 1,
      });

      expect(titles(page)).toEqual([
        "Pré-venda atrasada",
        "Pré-venda sem data",
        "Recente",
      ]);
    });
  });

  describe("páginas", () => {
    /** `n` Publications, da mais recente (`#01`) para a mais antiga. */
    function many(n: number) {
      return Array.from({ length: n }, (_, i) =>
        publication({
          title: `#${String(i + 1).padStart(2, "0")}`,
          releaseDate: `2026-01-${String(28 - i).padStart(2, "0")}`,
        }),
      );
    }

    it("tem 24 por página, com o total e o número de páginas", async () => {
      await seed(...many(26));

      const first = await catalog.searchPublications({
        sort: "recent",
        page: 1,
      });
      const second = await catalog.searchPublications({
        sort: "recent",
        page: 2,
      });

      expect(first).toMatchObject({
        total: 26,
        page: 1,
        pageSize: 24,
        totalPages: 2,
      });
      expect(first.items).toHaveLength(24);
      expect(titles(second)).toEqual(["#25", "#26"]);
      expect(second).toMatchObject({ total: 26, page: 2, totalPages: 2 });
    });

    it("devolve uma página além do fim vazia, com o total real", async () => {
      await seed(...many(3));

      const page = await catalog.searchPublications({
        sort: "recent",
        page: 5,
      });

      expect(page).toMatchObject({
        items: [],
        total: 3,
        page: 5,
        totalPages: 1,
      });
    });

    it("num Catalog vazio, não tem nenhuma página", async () => {
      const page = await catalog.searchPublications({
        sort: "recent",
        page: 1,
      });

      expect(page).toMatchObject({ items: [], total: 0, totalPages: 0 });
    });
  });

  it("resume cada Publication para a lista, contando as capas variantes em coverCount", async () => {
    const withVariants = await repos.publications.create(
      publication({
        title: "Absolute Batman 07",
        coverUrl: "https://cdn.fake.test/abatm007.webp",
        isPreSale: true,
        pending: true,
        publisherCollection: {
          code: "ABATM",
          name: "Absolute Batman",
          number: "7",
        },
        variants: [
          { sku: "TSTV", coverUrl: "https://cdn.fake.test/v.webp" },
          { sku: "TSTV2", coverUrl: null },
        ],
      }),
    );
    await seed(
      publication({ title: "Só a principal", releaseDate: "2020-01-01" }),
    );

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(items).toEqual([
      {
        id: withVariants._id.toHexString(),
        title: "Absolute Batman 07",
        coverUrl: "https://cdn.fake.test/abatm007.webp",
        isPreSale: true,
        pending: true,
        coverCount: 3,
        publisherCollection: { name: "Absolute Batman", number: "7" },
      },
      expect.objectContaining({
        title: "Só a principal",
        coverCount: 1,
        publisherCollection: null,
      }),
    ]);
  });

  it("não mostra nem conta as Publications apagadas", async () => {
    const deleted = await repos.publications.create(
      publication({ title: "Apagada" }),
    );
    await seed(publication({ title: "Viva" }));
    await repos.publications.softDelete(deleted._id);

    const page = await catalog.searchPublications({ sort: "recent", page: 1 });

    expect(titles(page)).toEqual(["Viva"]);
    expect(page.total).toBe(1);
  });
});
