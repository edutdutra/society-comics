import { type Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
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
function publication(overrides: Partial<NewPublication> = {}): NewPublication {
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

async function seed(...docs: NewPublication[]) {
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

describe("busca por texto", () => {
  const search = (text: string) =>
    catalog.searchPublications({ sort: "recent", page: 1, text });

  it("ignora acentos e caixa: titas acha Titãs", async () => {
    await seed(
      publication({ title: "Jovens Titãs 01" }),
      publication({ title: "Liga da Justiça 01" }),
    );

    expect(titles(await search("TITAS"))).toEqual(["Jovens Titãs 01"]);
  });

  it("aceita o começo de uma palavra: bat acha Batman", async () => {
    await seed(
      publication({ title: "Batman 01" }),
      publication({ title: "Combate Final" }),
    );

    expect(titles(await search("bat"))).toEqual(["Batman 01"]);
  });

  it("acha por autor, por Publisher Collection, pela Series reunida e por ISBN", async () => {
    await seed(
      publication({ title: "Por autor", authors: ["Tom King"] }),
      publication({
        title: "Por coleção",
        publisherCollection: {
          code: "ASBAT",
          name: "A Saga do Batman",
          number: "1",
        },
      }),
      publication({
        title: "Pela Series",
        contents: [
          {
            issueId: new ObjectId(),
            number: "1",
            series: {
              _id: new ObjectId(),
              title: "Nightwing",
              startYear: 2016,
            },
          },
        ],
      }),
      publication({ title: "Por ISBN", isbn: "9786525912345" }),
    );

    expect(titles(await search("king"))).toEqual(["Por autor"]);
    expect(titles(await search("saga batman"))).toEqual(["Por coleção"]);
    expect(titles(await search("nightwing"))).toEqual(["Pela Series"]);
    expect(titles(await search("9786525912345"))).toEqual(["Por ISBN"]);
  });

  it("exige que toda palavra case", async () => {
    await seed(
      publication({ title: "Batman: Ano Um" }),
      publication({ title: "Batman: O Cavaleiro das Trevas" }),
    );

    expect(titles(await search("batman ano"))).toEqual(["Batman: Ano Um"]);
    expect(titles(await search("batman superman"))).toEqual([]);
  });

  it("põe primeiro o título que começa com o texto, depois o que tem todas as palavras, depois o resto", async () => {
    await seed(
      publication({
        title: "Coleção de Batman",
        releaseDate: "2026-12-01",
        publisherCollection: { code: "X", name: "Batman Ano Um", number: null },
      }),
      publication({ title: "Ano Um de Batman", releaseDate: "2026-11-01" }),
      publication({ title: "Batman Ano Um", releaseDate: "2020-01-01" }),
      publication({
        title: "Batman Ano Um Especial",
        releaseDate: "2021-01-01",
      }),
    );

    // dentro de cada grupo, a ordem escolhida: as mais recentes primeiro
    expect(titles(await search("batman ano um"))).toEqual([
      "Batman Ano Um Especial",
      "Batman Ano Um",
      "Ano Um de Batman",
      "Coleção de Batman",
    ]);
  });

  it("usa só as primeiras palavras de um texto muito longo", async () => {
    const title = "Batman Ano Um Edição Definitiva de Luxo Volume Único";
    await seed(publication({ title }));

    // as 8 primeiras casam; as que passam do limite não precisam casar
    const text = "batman ano um edicao definitiva de luxo volume sem par algum";
    expect(titles(await search(text))).toEqual([title]);
  });

  it("sem palavras para buscar, lista tudo", async () => {
    await seed(publication({ title: "A" }), publication({ title: "B" }));

    expect((await search("  —  ")).total).toBe(2);
  });

  it("recalcula a busca quando a Publication é alterada", async () => {
    const saved = await repos.publications.create(
      publication({ title: "Título Antigo" }),
    );

    await repos.publications.update(saved._id, { title: "Título Novo" });

    expect(titles(await search("novo"))).toEqual(["Título Novo"]);
    expect(titles(await search("antigo"))).toEqual([]);
  });

  it("a busca reflete duas alterações simultâneas em campos diferentes", async () => {
    const saved = await repos.publications.create(
      publication({ title: "Título Antigo", authors: ["Autora Antiga"] }),
    );

    await Promise.all([
      repos.publications.update(saved._id, { title: "Título Novo" }),
      repos.publications.update(saved._id, { authors: ["Autora Nova"] }),
    ]);

    expect(titles(await search("novo nova"))).toEqual(["Título Novo"]);
  });
});

describe("documentos gravados antes de um campo existir", () => {
  it("aparecem na lista e na página, desde que tenham o que elas mostram", async () => {
    const saved = await repos.publications.create(
      publication({ title: "Antiga" }),
    );
    // como um documento gravado antes desses campos entrarem no schema
    await db
      .collection("publications")
      .updateOne(
        { _id: saved._id },
        { $unset: { missingFields: "", prices: "", "source.kind": "" } },
      );

    const page = await catalog.searchPublications({ sort: "recent", page: 1 });
    const detail = await catalog.getPublication(saved._id.toHexString());

    expect(titles(page)).toEqual(["Antiga"]);
    expect(detail?.title).toBe("Antiga");
  });
});

describe("getPublication", () => {
  it("devolve o detalhe, com as variantes e as Issues na ordem, sem preço nem ISBN", async () => {
    const batman = new ObjectId();
    const superman = new ObjectId();
    const saved = await repos.publications.create(
      publication({
        title: "A Saga do Batman 12",
        isbn: "9786525912345",
        coverUrl: "https://cdn.fake.test/capa.webp",
        releaseDate: "2026-10-05",
        pages: 196,
        binding: "Capa dura",
        authors: ["Tom King", "Mikel Janín"],
        editorial: "DC",
        publisherCollection: {
          code: "ASBAT",
          name: "A Saga do Batman",
          number: "12",
        },
        variants: [
          { sku: "TSTV", coverUrl: "https://cdn.fake.test/v1.webp" },
          { sku: "TSTV2", coverUrl: null },
        ],
        prices: [
          { cents: 8990, currency: "BRL", seenAt: new Date("2026-09-01") },
          { cents: 9490, currency: "BRL", seenAt: new Date("2026-11-10") },
          { cents: 9190, currency: "BRL", seenAt: new Date("2026-10-01") },
        ],
        contents: [
          {
            issueId: new ObjectId(),
            number: "45",
            series: { _id: batman, title: "Batman", startYear: 2016 },
          },
          {
            issueId: new ObjectId(),
            number: null,
            series: {
              _id: superman,
              title: "Superman Especial",
              startYear: null,
            },
          },
          {
            issueId: new ObjectId(),
            number: "44",
            series: { _id: batman, title: "Batman", startYear: 2016 },
          },
        ],
        originalContent: {
          text: "Batman (2016) 45; Superman Especial; Batman (2016) 44; Prévia",
          unparsed: ["Prévia"],
        },
        pending: true,
      }),
    );

    const detail = await catalog.getPublication(saved._id.toHexString());

    expect(detail).toEqual({
      id: saved._id.toHexString(),
      title: "A Saga do Batman 12",
      coverUrl: "https://cdn.fake.test/capa.webp",
      isPreSale: false,
      pending: true,
      releaseDate: "2026-10-05",
      pages: 196,
      binding: "Capa dura",
      authors: ["Tom King", "Mikel Janín"],
      editorial: "DC",
      publisherCollection: { name: "A Saga do Batman", number: "12" },
      sourceUrl: saved.source.url,
      variants: [
        { sku: "TSTV", coverUrl: "https://cdn.fake.test/v1.webp" },
        { sku: "TSTV2", coverUrl: null },
      ],
      contents: [
        { name: "Batman (2016) #45", searchText: "Batman (2016) 45" },
        { name: "Superman Especial", searchText: "Superman Especial" },
        { name: "Batman (2016) #44", searchText: "Batman (2016) 44" },
      ],
      unparsed: ["Prévia"],
    });
  });

  it("traz null nos dados ausentes", async () => {
    const saved = await repos.publications.create(
      publication({ releaseDate: null }),
    );

    const detail = await catalog.getPublication(saved._id.toHexString());

    expect(detail).toMatchObject({
      releaseDate: null,
      pages: null,
      binding: null,
      editorial: null,
      publisherCollection: null,
      authors: [],
      variants: [],
      contents: [],
      unparsed: [],
    });
  });

  it("dá null para um id inválido, inexistente ou apagado", async () => {
    const deleted = await repos.publications.create(publication());
    await repos.publications.softDelete(deleted._id);

    for (const id of [
      "nao-e-um-id",
      "",
      // 12 caracteres: o driver aceitaria como id
      "abcdefghijkl",
      new ObjectId().toHexString(),
      deleted._id.toHexString(),
    ]) {
      expect(await catalog.getPublication(id)).toBeNull();
    }
  });
});
