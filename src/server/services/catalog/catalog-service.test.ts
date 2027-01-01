import { type Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type {
  CatalogQueryInput,
  CatalogScope,
} from "@/server/schemas/catalog/catalog-query";
import type { IssueRef } from "@/server/schemas/models/issue";
import type { Publication } from "@/server/schemas/models/publication";
import { createServices, type Services } from "@/server/services";
import { OriginalContentParser } from "@/server/services/importer/original-content-parser";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let services: Services;
let viewer: ObjectId;

/** A `CatalogService` vista pelo dono do app: as leituras pessoais usam o id dele. */
const catalog = {
  searchPublications: (query: CatalogQueryInput) =>
    services.catalog.searchPublications(query, viewer),
  collectionNeighbors: (id: string) =>
    services.catalog.collectionNeighbors(id, viewer),
  getPublication: (id: string) => services.catalog.getPublication(id, viewer),
  filterOptions: (scope: CatalogScope = "catalog") =>
    services.catalog.filterOptions(scope, viewer),
};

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
  viewer = (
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

/** Como `seed`, mas devolve cada Publication na posição dela, sem `undefined`. */
async function seedEach<const N extends NewPublication[]>(
  ...docs: N
): Promise<{ [K in keyof N]: Publication }> {
  const created: Publication[] = [];
  for (const doc of docs) created.push(await repos.publications.create(doc));
  return created as { [K in keyof N]: Publication };
}

const titles = (page: { items: { title: string }[] }) =>
  page.items.map((item) => item.title);

/**
 * Uma Issue gravada no Catalog, com a Series dela, como o importador as
 * deixa; devolve a cópia que vai em `contents`. `aliases` são os nomes
 * alternativos da Series, cada um com o ano.
 */
async function savedIssue(
  title: string,
  startYear: number | null,
  number: string | null,
  aliases: [string, number | null][] = [],
): Promise<IssueRef> {
  const key = OriginalContentParser.seriesKey(title, startYear);
  const series = await repos.series.upsert(
    { key },
    {
      key,
      title,
      startYear,
      aliases: aliases.map(([alias, year]) =>
        OriginalContentParser.seriesKey(alias, year),
      ),
    },
  );
  const seriesRef = { _id: series._id, title, startYear };
  const issue = await repos.issues.create({ number, series: seriesRef });
  return { issueId: issue._id, number, series: seriesRef };
}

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
        matchedIssue: null,
        coverSku: null,
        owned: false,
        onOrder: false,
        wanted: false,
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

describe("ordens title e number", () => {
  const sorted = (sort: CatalogQueryInput["sort"]) =>
    catalog.searchPublications({ sort, page: 1 });

  it("title ordena alfabeticamente, ignorando acentos e caixa", async () => {
    await seed(
      publication({ title: "Zatanna" }),
      publication({ title: "Ártemis" }),
      publication({ title: "batman" }),
      publication({ title: "Asa Noturna" }),
    );

    expect(titles(await sorted("title"))).toEqual([
      "Ártemis",
      "Asa Noturna",
      "batman",
      "Zatanna",
    ]);
  });

  it("title põe o mesmo título (as Publications de uma coleção) na ordem do número", async () => {
    const absolute = (number: string) =>
      publication({
        title: "Absolute Batman",
        publisherCollection: { code: "ABATM", name: "Absolute Batman", number },
      });
    await seed(absolute("10"), absolute("2"), absolute("1"));

    const page = await sorted("title");

    expect(page.items.map((item) => item.publisherCollection?.number)).toEqual([
      "1",
      "2",
      "10",
    ]);
  });

  it("number ordena por coleção e, dentro dela, pelo número (10 depois de 9); sem coleção, entra pelo título", async () => {
    const saga = (code: string, number: string | null) => ({
      code,
      name: "A Saga do Batman",
      number,
    });
    await seed(
      publication({ title: "Avulsa" }),
      publication({
        title: "Saga 10",
        publisherCollection: saga("SAGA", "10"),
      }),
      publication({
        title: "Ábaco 2",
        publisherCollection: { code: "ABACO", name: "Ábaco", number: "2" },
      }),
      publication({ title: "Saga 9", publisherCollection: saga("SAGA", "9") }),
      publication({
        title: "Saga sem nº",
        publisherCollection: saga("SAGA", null),
      }),
      publication({ title: "Saga 1", publisherCollection: saga("SAGA", "1") }),
      // outra coleção com o mesmo nome: fica num bloco próprio
      publication({
        title: "Saga B 1",
        publisherCollection: saga("SAGAB", "1"),
      }),
    );

    // palavra por palavra, como no título: "a saga" vem antes de "abaco"
    expect(titles(await sorted("number"))).toEqual([
      "Saga sem nº",
      "Saga 1",
      "Saga 9",
      "Saga 10",
      "Saga B 1",
      "Ábaco 2",
      "Avulsa",
    ]);
  });
});

describe("filtros", () => {
  const filtered = (filters: Partial<CatalogQueryInput>) =>
    catalog.searchPublications({ sort: "recent", page: 1, ...filters });

  const collection = (code: string, name: string, number: string | null) => ({
    code,
    name,
    number,
  });

  beforeEach(async () => {
    await seed(
      publication({
        title: "Saga 1",
        publisherCollection: collection("SAGA", "A Saga", "1"),
        releaseDate: "2025-12-31",
      }),
      publication({
        title: "Saga 2",
        publisherCollection: collection("SAGA", "A Saga", "2"),
        releaseDate: "2026-01-01",
        isPreSale: true,
      }),
      publication({
        title: "Avulsa",
        releaseDate: "2026-06-15",
        pending: true,
      }),
      publication({ title: "Sem dados", releaseDate: null }),
    );
  });

  it.each<[string, Partial<CatalogQueryInput>, string[]]>([
    [
      "Publisher Collection",
      { publisherCollection: "SAGA" },
      ["Saga 2", "Saga 1"],
    ],
    ["pré-venda", { preSale: true }, ["Saga 2"]],
    ["pendentes", { pending: true }, ["Avulsa"]],
  ])("filtra por %s", async (_name, filters, expected) => {
    expect(titles(await filtered(filters))).toEqual(expected);
  });

  it("combina os filtros entre si e com o texto, e o total conta só os que passam", async () => {
    const byFilters = await filtered({
      publisherCollection: "SAGA",
      preSale: true,
    });
    const withText = await filtered({
      publisherCollection: "SAGA",
      text: "saga 1",
    });

    expect(titles(byFilters)).toEqual(["Saga 2"]);
    expect(byFilters.total).toBe(1);
    expect(titles(withText)).toEqual(["Saga 1"]);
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

  it("acha pelo número na Publisher Collection, que não está no título", async () => {
    const absolute = (number: string) =>
      publication({
        title: "Absolute Batman",
        publisherCollection: { code: "ABATM", name: "Absolute Batman", number },
      });
    await seed(absolute("3"), absolute("4"));

    const page = await search("absolute batman 3");

    expect(page.items.map((item) => item.publisherCollection?.number)).toEqual([
      "3",
    ]);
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

describe("busca por Issue", () => {
  const search = (text: string) =>
    catalog.searchPublications({ text, sort: "recent", page: 1 });

  it("Batman (2016) 45 traz as Publications com essa Issue, com a Issue que casou", async () => {
    const batman45 = await savedIssue("Batman", 2016, "45");
    const batman46 = await savedIssue("Batman", 2016, "46");
    await seed(
      publication({ title: "A Saga do Batman 3", contents: [batman45] }),
      publication({ title: "A Saga do Batman 4", contents: [batman46] }),
    );

    const page = await search("Batman (2016) 45");

    expect(page.items.map((item) => [item.title, item.matchedIssue])).toEqual([
      ["A Saga do Batman 3", { name: "Batman (2016) #45" }],
    ]);
  });

  it("Batman 45 casa com qualquer ano", async () => {
    const de2011 = await savedIssue("Batman", 2011, "45");
    const de2016 = await savedIssue("Batman", 2016, "45");
    const robin = await savedIssue("Batman and Robin", 2011, "45");
    await seed(
      publication({ title: "Batman: Novos 52", contents: [de2011] }),
      publication({ title: "Batman: Renascimento", contents: [de2016] }),
      publication({ title: "Dupla Dinâmica", contents: [robin] }),
    );

    const page = await search("Batman 45");

    expect(titles(page).sort()).toEqual([
      "Batman: Novos 52",
      "Batman: Renascimento",
    ]);
  });

  it("um Series Alias também acha", async () => {
    const issue = await savedIssue("Adventures of Superman", 1987, "500", [
      ["As Aventuras do Superman", 1987],
    ]);
    await seed(publication({ title: "Superman: Retorno", contents: [issue] }));

    const page = await search("As Aventuras do Superman (1987) 500");

    expect(page.items.map((item) => [item.title, item.matchedIssue])).toEqual([
      [
        "Superman: Retorno",
        {
          name: "Adventures of Superman (1987) #500",
        },
      ],
    ]);
  });

  it("as Publications com a Issue vêm antes das que só casaram por palavra", async () => {
    const issue = await savedIssue("Batman", 2016, "45");
    await seed(
      publication({ title: "Batman 45 Anos", releaseDate: "2026-06-01" }),
      publication({
        title: "A Saga do Batman 3",
        releaseDate: "2020-01-01",
        contents: [issue],
      }),
    );

    const page = await search("Batman 45");

    expect(
      page.items.map((item) => [item.title, item.matchedIssue?.name]),
    ).toEqual([
      ["A Saga do Batman 3", "Batman (2016) #45"],
      ["Batman 45 Anos", undefined],
    ]);
  });

  it("a busca pelo título de uma Series acha as Publications que reúnem Issues dela", async () => {
    const issue = await savedIssue("Detective Comics", 2016, "1000");
    await seed(
      publication({ title: "Edição Histórica", contents: [issue] }),
      publication({ title: "Outra Coisa" }),
    );

    const page = await search("detective comics");

    expect(page.items.map((item) => [item.title, item.matchedIssue])).toEqual([
      ["Edição Histórica", null],
    ]);
  });

  it("um texto com mais de uma Issue não é busca por Issue", async () => {
    const issue = await savedIssue("Batman", 2016, "45");
    await seed(publication({ title: "A Saga do Batman 3", contents: [issue] }));

    expect(titles(await search("Batman (2016) 45-46"))).toEqual([]);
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
  it("uma sem `contents` não derruba a busca por Issue", async () => {
    const issue = await savedIssue("Batman", 2016, "45");
    await seed(publication({ title: "A Saga do Batman 3", contents: [issue] }));
    const old = await repos.publications.create(
      publication({ title: "Batman 45 Anos" }),
    );
    await db
      .collection("publications")
      .updateOne({ _id: old._id }, { $unset: { contents: "" } });

    const page = await catalog.searchPublications({
      text: "Batman 45",
      sort: "recent",
      page: 1,
    });

    expect(titles(page)).toEqual(["A Saga do Batman 3", "Batman 45 Anos"]);
  });
});

describe("filterOptions", () => {
  it("devolve só as Publisher Collections das Publications não apagadas, em ordem alfabética", async () => {
    await seed(
      publication({
        publisherCollection: { code: "SAGA", name: "A Saga", number: "1" },
      }),
      publication({
        publisherCollection: { code: "SAGA", name: "A Saga", number: "2" },
      }),
      publication({
        publisherCollection: { code: "ABS", name: "Absolute", number: null },
      }),
      publication({ publisherCollection: null }),
    );
    const deleted = await repos.publications.create(
      publication({
        publisherCollection: { code: "OLD", name: "Antiga", number: "1" },
      }),
    );
    await repos.publications.softDelete(deleted._id);

    expect(await catalog.filterOptions()).toEqual({
      publisherCollections: [
        { code: "SAGA", name: "A Saga", numbered: true, followed: false },
        { code: "ABS", name: "Absolute", numbered: false, followed: false },
      ],
    });
  });

  it("com nomes diferentes para o mesmo código, a coleção aparece uma vez, sempre com o mesmo nome", async () => {
    await seed(
      publication({
        publisherCollection: { code: "SAGA", name: "Saga Antiga", number: "1" },
      }),
      publication({
        publisherCollection: { code: "SAGA", name: "A Saga Nova", number: "2" },
      }),
    );

    const { publisherCollections } = await catalog.filterOptions();

    // o primeiro nome em ordem alfabética
    expect(publisherCollections).toEqual([
      { code: "SAGA", name: "A Saga Nova", numbered: true, followed: false },
    ]);
  });

  it("numbered diz se alguma Publication da coleção tem número inteiro", async () => {
    await seed(
      publication({
        publisherCollection: { code: "MIX", name: "Mista", number: null },
      }),
      publication({
        publisherCollection: { code: "MIX", name: "Mista", number: "3" },
      }),
      publication({
        publisherCollection: {
          code: "ESP",
          name: "Especiais",
          number: "Especial",
        },
      }),
    );

    const { publisherCollections } = await catalog.filterOptions();

    expect(publisherCollections).toEqual([
      { code: "ESP", name: "Especiais", numbered: false, followed: false },
      { code: "MIX", name: "Mista", numbered: true, followed: false },
    ]);
  });

  it("sem Publications, tudo vazio", async () => {
    expect(await catalog.filterOptions()).toEqual({
      publisherCollections: [],
    });
  });
});

describe("getPublication", () => {
  it("devolve o detalhe, com as variantes e as Issues na ordem, sem preço, ISBN, lançamento, páginas, encadernação nem loja", async () => {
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
      authors: ["Tom King", "Mikel Janín"],
      publisher: null,
      originalPublisher: "DC",
      publisherCollection: {
        code: "ASBAT",
        name: "A Saga do Batman",
        number: "12",
      },
      variants: [
        { sku: "TSTV", coverUrl: "https://cdn.fake.test/v1.webp" },
        { sku: "TSTV2", coverUrl: null },
      ],
      contents: [
        { name: "Batman (2016) #45" },
        { name: "Superman Especial" },
        { name: "Batman (2016) #44" },
      ],
      unparsed: ["Prévia"],
      // a Variant TSTV2 está sem capa
      backfillable: true,
      mainCoverSku: saved.source.sku,
      ownedCovers: [],
      onOrderCovers: [],
      wantedCovers: [],
      wantsAnyCover: false,
      followed: false,
    });
  });

  it('wantedCovers traz as capas específicas que quem vê quer, e wantsAnyCover, o "qualquer capa"', async () => {
    const [specific, any] = await seed(
      publication({ variants: [{ sku: "TSTWV", coverUrl: null }] }),
      publication(),
    );
    if (!specific || !any) throw new Error("seed");
    const specificId = specific._id.toHexString();
    await services.wishlist.add(viewer, specificId, "TSTWV");
    await services.wishlist.add(viewer, specificId, specific.source.sku);
    await services.wishlist.remove(viewer, specificId, specific.source.sku);
    await services.wishlist.add(viewer, any._id.toHexString());

    const specificDetail = await catalog.getPublication(specificId);
    const anyDetail = await catalog.getPublication(any._id.toHexString());

    expect(specificDetail).toMatchObject({
      wantedCovers: ["TSTWV"],
      wantsAnyCover: false,
    });
    expect(anyDetail).toMatchObject({ wantedCovers: [], wantsAnyCover: true });
  });

  it("ownedCovers traz as capas que quem vê tem, só as ativas", async () => {
    const saved = await repos.publications.create(
      publication({
        variants: [
          { sku: "TSTOW1", coverUrl: null },
          { sku: "TSTOW2", coverUrl: null },
        ],
      }),
    );
    const id = saved._id.toHexString();
    await services.collection.add(viewer, id);
    await services.collection.add(viewer, id, "TSTOW1");
    await services.collection.add(viewer, id, "TSTOW2");
    await services.collection.remove(viewer, id, "TSTOW2");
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
    await services.collection.add(other, id, "TSTOW2");

    const detail = await catalog.getPublication(id);

    expect(detail?.ownedCovers.sort()).toEqual(
      [saved.source.sku, "TSTOW1"].sort(),
    );
  });

  it("traz null nos dados ausentes", async () => {
    const saved = await repos.publications.create(
      publication({ releaseDate: null }),
    );

    const detail = await catalog.getPublication(saved._id.toHexString());

    expect(detail).toMatchObject({
      publisher: null,
      originalPublisher: null,
      publisherCollection: null,
      authors: [],
      variants: [],
      contents: [],
      unparsed: [],
    });
  });

  it("dá a Panini como editora de uma Publication da loja da Panini", async () => {
    const base = publication();
    const saved = await repos.publications.create({
      ...base,
      source: { ...base.source, name: "panini" },
    });

    const detail = await catalog.getPublication(saved._id.toHexString());

    expect(detail?.publisher).toBe("Panini");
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

describe("collectionNeighbors", () => {
  /** Uma Publication da Publisher Collection `code`, com o número dado. */
  const inCollection = (
    code: string,
    number: string | null,
    overrides: Partial<NewPublication> = {},
  ) =>
    publication({
      title: `${code} ${number ?? "especial"}`,
      publisherCollection: { code, name: `Coleção ${code}`, number },
      ...overrides,
    });

  async function neighborsOf(title: string) {
    const doc = await repos.publications.findOne({ title });
    if (!doc) throw new Error(`${title} not seeded`);
    return titles({
      items: await catalog.collectionNeighbors(doc._id.toHexString()),
    });
  }

  it("traz a primeira, a anterior, a seguinte e a última, na ordem do número", async () => {
    await seed(
      ...["10", "1", "5", "6", "7", "2"].map((n) => inCollection("ABC", n)),
      inCollection("XYZ", "4"),
    );

    expect(await neighborsOf("ABC 6")).toEqual([
      "ABC 1",
      "ABC 5",
      "ABC 7",
      "ABC 10",
    ]);
  });

  it("não repete uma Publication que é, ao mesmo tempo, a primeira e a anterior", async () => {
    await seed(...["1", "2", "3"].map((n) => inCollection("ABC", n)));

    expect(await neighborsOf("ABC 2")).toEqual(["ABC 1", "ABC 3"]);
    expect(await neighborsOf("ABC 1")).toEqual(["ABC 2", "ABC 3"]);
  });

  it("ordena pelo número como inteiro, não como texto", async () => {
    await seed(...["9", "10", "11", "100"].map((n) => inCollection("ABC", n)));

    expect(await neighborsOf("ABC 10")).toEqual(["ABC 9", "ABC 11", "ABC 100"]);
  });

  it("ignora as sem número inteiro e, para uma sem número, traz só a primeira e a última", async () => {
    await seed(
      ...["1", "2", "3", "4"].map((n) => inCollection("ABC", n)),
      inCollection("ABC", null),
      inCollection("ABC", "2A"),
    );

    expect(await neighborsOf("ABC especial")).toEqual(["ABC 1", "ABC 4"]);
    expect(await neighborsOf("ABC 3")).toEqual(["ABC 1", "ABC 2", "ABC 4"]);
  });

  it("deixa de fora as apagadas", async () => {
    const [, , last] = await seed(
      ...["1", "2", "3"].map((n) => inCollection("ABC", n)),
    );
    if (!last) throw new Error("seed failed");
    await repos.publications.softDelete(last._id);

    expect(await neighborsOf("ABC 1")).toEqual(["ABC 2"]);
  });

  it("não traz nenhuma sem Publisher Collection, sozinha nela ou com id inválido", async () => {
    await seed(publication({ title: "Avulsa" }), inCollection("ABC", "1"));

    expect(await neighborsOf("Avulsa")).toEqual([]);
    expect(await neighborsOf("ABC 1")).toEqual([]);
    expect(await catalog.collectionNeighbors("nao-existe")).toEqual([]);
    expect(
      await catalog.collectionNeighbors("000000000000000000000000"),
    ).toEqual([]);
  });
});

describe("owned: se quem vê tem alguma capa", () => {
  /** O id de uma Publication semeada, em hex. */
  const hex = (doc: { _id: ObjectId } | undefined) => {
    if (!doc) throw new Error("Publication not seeded");
    return doc._id.toHexString();
  };

  it("vem nos resumos da lista", async () => {
    const [mine] = await seed(
      publication({ title: "Minha", releaseDate: "2026-02-01" }),
      publication({ title: "Outra", releaseDate: "2026-01-01" }),
    );
    await services.collection.add(viewer, hex(mine));

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(items.map(({ title, owned }) => [title, owned])).toEqual([
      ["Minha", true],
      ["Outra", false],
    ]);
  });

  it("vem nos resumos de collectionNeighbors", async () => {
    const pubs = await seed(
      ...["1", "2", "3"].map((number) =>
        publication({
          title: `ABC ${number}`,
          publisherCollection: { code: "ABC", name: "ABC", number },
        }),
      ),
    );
    const [first, middle] = pubs;
    await services.collection.add(viewer, hex(first));

    const neighbors = await catalog.collectionNeighbors(hex(middle));

    expect(neighbors.map(({ title, owned }) => [title, owned])).toEqual([
      ["ABC 1", true],
      ["ABC 3", false],
    ]);
  });

  it("os itens de outro usuário não contam", async () => {
    const [pub] = await seed(publication({ title: "Dela" }));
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
    await services.collection.add(other, hex(pub));

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(items.map(({ owned }) => owned)).toEqual([false]);
  });

  it("uma capa tirada não conta", async () => {
    const [pub] = await seed(publication({ title: "Tirada" }));
    const id = hex(pub);
    await services.collection.add(viewer, id);
    await services.collection.remove(viewer, id);

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(items.map(({ owned }) => owned)).toEqual([false]);
  });
});

describe("onOrder: se as capas que quem vê tem estão a caminho", () => {
  const hex = (doc: { _id: ObjectId } | undefined) => {
    if (!doc) throw new Error("Publication not seeded");
    return doc._id.toHexString();
  };

  it("no resumo, é verdadeiro só quando todas as capas estão a caminho", async () => {
    const [todas, umaChegou] = await seedEach(
      publication({ title: "Todas a caminho", releaseDate: "2026-03-01" }),
      publication({
        title: "Uma chegou",
        releaseDate: "2026-02-01",
        variants: [{ sku: "TSTUMA", coverUrl: null }],
      }),
      publication({ title: "Sem item", releaseDate: "2026-01-01" }),
    );
    await services.collection.add(viewer, hex(todas), null, true);
    await services.collection.add(viewer, hex(umaChegou), null, true);
    await services.collection.add(viewer, hex(umaChegou), "TSTUMA");

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(
      items.map(({ title, owned, onOrder }) => [title, owned, onOrder]),
    ).toEqual([
      ["Todas a caminho", true, true],
      ["Uma chegou", true, false],
      ["Sem item", false, false],
    ]);
  });

  it("em Minha coleção, é o estado da capa de cada cartão", async () => {
    const [pub] = await seedEach(
      publication({ variants: [{ sku: "TSTVAR2", coverUrl: null }] }),
    );
    await services.collection.add(viewer, hex(pub), null, true);
    await services.collection.add(viewer, hex(pub), "TSTVAR2");

    const { items } = await catalog.searchPublications({
      scope: "collection",
      sort: "added",
      page: 1,
    });

    expect(
      Object.fromEntries(
        items.map(({ coverSku, onOrder }) => [coverSku, onOrder]),
      ),
    ).toEqual({ [pub.source.sku]: true, TSTVAR2: false });
  });

  it("na página, onOrderCovers traz as capas a caminho", async () => {
    const [pub] = await seedEach(
      publication({ variants: [{ sku: "TSTVAR3", coverUrl: null }] }),
    );
    await services.collection.add(viewer, hex(pub), null, true);
    await services.collection.add(viewer, hex(pub), "TSTVAR3");

    const detail = await catalog.getPublication(hex(pub));

    expect(detail?.ownedCovers.sort()).toEqual(
      [pub.source.sku, "TSTVAR3"].sort(),
    );
    expect(detail?.onOrderCovers).toEqual([pub.source.sku]);
  });

  it("na página, followed diz se quem vê acompanha a coleção da editora da Publication", async () => {
    const [saga, outra, single] = await seedEach(
      publication({
        publisherCollection: { code: "SAGA", name: "A Saga", number: "1" },
      }),
      publication({
        publisherCollection: { code: "OUTRA", name: "Outra", number: "1" },
      }),
      publication(),
    );
    await services.follows.follow(viewer, "SAGA", "all");

    expect((await catalog.getPublication(hex(saga)))?.followed).toBe(true);
    expect((await catalog.getPublication(hex(outra)))?.followed).toBe(false);
    expect((await catalog.getPublication(hex(single)))?.followed).toBe(false);
    const visitor = await services.catalog.getPublication(hex(saga), null);
    expect(visitor?.followed).toBe(false);
  });

  it('um item a caminho conta como "Tenho" no filtro', async () => {
    const [pub] = await seedEach(publication({ title: "A caminho" }));
    await services.collection.add(viewer, hex(pub), null, true);

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
      owned: true,
    });

    expect(items.map(({ title }) => title)).toEqual(["A caminho"]);
  });
});

describe('filtro owned: "Tenho / Não tenho"', () => {
  const filtered = (filters: Partial<CatalogQueryInput>) =>
    catalog.searchPublications({ sort: "title", page: 1, ...filters });

  beforeEach(async () => {
    const saga = { code: "SAGA", name: "A Saga" };
    const [saga1, saga2, , avulsa, tirada] = await seedEach(
      publication({
        title: "Saga 1",
        publisherCollection: { ...saga, number: "1" },
        variants: [{ sku: "SAGA1V", coverUrl: null }],
      }),
      publication({
        title: "Saga 2",
        publisherCollection: { ...saga, number: "2" },
        isPreSale: true,
      }),
      publication({
        title: "Saga 3",
        publisherCollection: { ...saga, number: "3" },
      }),
      publication({ title: "Avulsa" }),
      publication({ title: "Tirada" }),
    );
    // duas capas da mesma Publication contam uma vez
    await services.collection.add(viewer, saga1._id.toHexString());
    await services.collection.add(viewer, saga1._id.toHexString(), "SAGA1V");
    await services.collection.add(viewer, saga2._id.toHexString());
    await services.collection.add(viewer, tirada._id.toHexString());
    await services.collection.remove(viewer, tirada._id.toHexString());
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
    await services.collection.add(other, avulsa._id.toHexString());
  });

  it("owned: true guarda só as que quem vê tem, uma vez cada, e o total conta só elas", async () => {
    const page = await filtered({ owned: true });

    expect(titles(page)).toEqual(["Saga 1", "Saga 2"]);
    expect(page.total).toBe(2);
  });

  it("owned: false guarda as que quem vê não tem: as de outro usuário e as tiradas entram", async () => {
    const page = await filtered({ owned: false });

    expect(titles(page)).toEqual(["Avulsa", "Saga 3", "Tirada"]);
    expect(page.total).toBe(3);
  });

  it("combina com o texto e com os outros filtros", async () => {
    const missing = await filtered({
      owned: false,
      publisherCollection: "SAGA",
    });
    const ownedPreSale = await filtered({ owned: true, preSale: true });
    const ownedText = await filtered({ owned: true, text: "saga 1" });

    expect(titles(missing)).toEqual(["Saga 3"]);
    expect(titles(ownedPreSale)).toEqual(["Saga 2"]);
    expect(titles(ownedText)).toEqual(["Saga 1"]);
  });

  it.each<CatalogScope>([
    "collection",
    "wishlist",
  ])("owned no escopo %s dá validation_failed", async (scope) => {
    await expect(filtered({ scope, owned: true })).rejects.toMatchObject({
      code: "validation_failed",
    });
  });
});

describe('filtro onOrder: "A caminho" em "Minha coleção"', () => {
  const hex = (doc: { _id: ObjectId } | undefined) => {
    if (!doc) throw new Error("Publication not seeded");
    return doc._id.toHexString();
  };
  const mine = (filters: Partial<CatalogQueryInput>) =>
    catalog.searchPublications({
      scope: "collection",
      sort: "title",
      page: 1,
      ...filters,
    });
  const rows = (page: Awaited<ReturnType<typeof mine>>) =>
    page.items.map(({ title, coverSku }) => [title, coverSku]);

  it("mostra só os itens a caminho, uma linha por capa", async () => {
    const [duas, chegou] = await seedEach(
      publication({
        title: "Duas capas",
        variants: [
          { sku: "TSTDUA2", coverUrl: null },
          { sku: "TSTDUA3", coverUrl: null },
        ],
      }),
      publication({ title: "Já chegou" }),
    );
    await services.collection.add(viewer, hex(duas), null, true);
    await services.collection.add(viewer, hex(duas), "TSTDUA2", true);
    await services.collection.add(viewer, hex(duas), "TSTDUA3");
    await services.collection.add(viewer, hex(chegou), null);

    const page = await mine({ onOrder: true });

    expect(rows(page).sort()).toEqual(
      [
        ["Duas capas", duas?.source.sku],
        ["Duas capas", "TSTDUA2"],
      ].sort(),
    );
    expect(page.items.every((item) => item.onOrder)).toBe(true);
    expect(page.total).toBe(2);
  });

  it("combina com a busca e os outros filtros, e o total conta só os itens a caminho", async () => {
    const saga = { code: "SAGA", name: "A Saga" };
    const [saga1, saga2, saga3, outra] = await seedEach(
      publication({
        title: "Saga 1",
        publisherCollection: { ...saga, number: "1" },
      }),
      // pré-venda: entra a caminho
      publication({
        title: "Saga 2",
        isPreSale: true,
        publisherCollection: { ...saga, number: "2" },
      }),
      publication({
        title: "Saga 3",
        publisherCollection: { ...saga, number: "3" },
      }),
      publication({ title: "Outra" }),
    );
    await services.collection.add(viewer, hex(saga1), null);
    await services.collection.add(viewer, hex(saga2), null);
    await services.collection.add(viewer, hex(saga3), null, true);
    await services.collection.add(viewer, hex(outra), null, true);

    const text = await mine({ onOrder: true, text: "saga 3" });
    const collection = await mine({
      onOrder: true,
      publisherCollection: "SAGA",
    });
    const preSale = await mine({ onOrder: true, preSale: true });

    expect(rows(text)).toEqual([["Saga 3", saga3?.source.sku]]);
    expect(text.total).toBe(1);
    expect(rows(collection)).toEqual([
      ["Saga 2", saga2?.source.sku],
      ["Saga 3", saga3?.source.sku],
    ]);
    expect(collection.total).toBe(2);
    expect(rows(preSale)).toEqual([["Saga 2", saga2?.source.sku]]);
  });

  it("um item gravado antes do campo existir não aparece", async () => {
    const [pub] = await seedEach(publication({ title: "Antigo" }));
    await services.collection.add(viewer, hex(pub), null);
    await db
      .collection("collection_items")
      .updateMany({}, { $unset: { onOrder: "" } });

    const page = await mine({ onOrder: true });

    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
  });

  it.each<CatalogScope>([
    "catalog",
    "wishlist",
  ])("onOrder no escopo %s dá validation_failed", async (scope) => {
    await expect(mine({ scope, onOrder: true })).rejects.toMatchObject({
      code: "validation_failed",
    });
  });
});

describe("leitura sem User (Visitor)", () => {
  it("a lista, os filtros e a página da Publication vêm sem estado pessoal", async () => {
    const [pub, other] = await seedEach(
      publication({
        title: "ABC 1",
        publisherCollection: { code: "ABC", name: "ABC", number: "1" },
      }),
      publication({
        title: "ABC 2",
        publisherCollection: { code: "ABC", name: "ABC", number: "2" },
      }),
    );
    await services.collection.add(viewer, pub._id.toHexString());
    await services.wishlist.add(viewer, other._id.toHexString());
    const { catalog: service } = services;

    const page = await service.searchPublications(
      { sort: "title", page: 1 },
      null,
    );
    const neighbors = await service.collectionNeighbors(
      pub._id.toHexString(),
      null,
    );
    const detail = await service.getPublication(pub._id.toHexString(), null);
    const options = await service.filterOptions("catalog", null);

    expect(page.items.map(({ owned, wanted }) => [owned, wanted])).toEqual([
      [false, false],
      [false, false],
    ]);
    expect(neighbors.map(({ owned }) => owned)).toEqual([false]);
    expect(detail).toMatchObject({
      ownedCovers: [],
      wantedCovers: [],
      wantsAnyCover: false,
    });
    expect(options.publisherCollections).toHaveLength(1);
  });

  it.each<Partial<CatalogQueryInput>>([
    { scope: "collection", sort: "added" },
    { scope: "wishlist", sort: "added" },
    { owned: true, sort: "title" },
  ])("um escopo pessoal, ou o filtro owned, dá unauthenticated: %o", async (query) => {
    await expect(
      services.catalog.searchPublications(
        { page: 1, ...query } as CatalogQueryInput,
        null,
      ),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("filterOptions de uma lista pessoal dá unauthenticated", async () => {
    await expect(
      services.catalog.filterOptions("collection", null),
    ).rejects.toMatchObject({ code: "unauthenticated" });
  });
});

describe("escopo collection: Minha coleção", () => {
  /** Marca a capa como do usuário, no momento dado. */
  const mark = (
    pub: { _id: ObjectId },
    coverSku: string,
    addedAt = new Date(),
    userId = viewer,
  ) =>
    repos.collectionItems.mark(
      { userId, publicationId: pub._id, coverSku },
      addedAt,
    );

  const mine = (query: Partial<CatalogQueryInput> = {}) =>
    catalog.searchPublications({
      scope: "collection",
      sort: "added",
      page: 1,
      ...query,
    });

  it("tem um cartão por capa, com a imagem e o SKU dela, e o total conta itens", async () => {
    const [pub] = await seedEach(
      publication({
        title: "Com variante",
        coverUrl: "https://cdn.fake.test/principal.webp",
        variants: [
          { sku: "TSTVAR", coverUrl: "https://cdn.fake.test/variante.webp" },
        ],
      }),
      publication({ title: "Fora da coleção" }),
    );
    await mark(pub, pub.source.sku, new Date("2026-03-01"));
    await mark(pub, "TSTVAR", new Date("2026-03-02"));

    const page = await mine();

    expect(page.total).toBe(2);
    expect(
      page.items.map(({ title, coverSku, coverUrl, owned }) => ({
        title,
        coverSku,
        coverUrl,
        owned,
      })),
    ).toEqual([
      {
        title: "Com variante",
        coverSku: "TSTVAR",
        coverUrl: "https://cdn.fake.test/variante.webp",
        owned: true,
      },
      {
        title: "Com variante",
        coverSku: pub.source.sku,
        coverUrl: "https://cdn.fake.test/principal.webp",
        owned: true,
      },
    ]);
  });

  it("added ordena pelo último adicionado; as outras ordens também valem", async () => {
    const [a, b, c] = await seedEach(
      publication({ title: "A", releaseDate: "2026-01-01" }),
      publication({ title: "B", releaseDate: "2026-03-01" }),
      publication({ title: "C", releaseDate: "2026-02-01" }),
    );
    await mark(a, a.source.sku, new Date("2026-05-03"));
    await mark(b, b.source.sku, new Date("2026-05-01"));
    await mark(c, c.source.sku, new Date("2026-05-02"));

    expect(titles(await mine())).toEqual(["A", "C", "B"]);
    expect(titles(await mine({ sort: "recent" }))).toEqual(["B", "C", "A"]);
    expect(titles(await mine({ sort: "title" }))).toEqual(["A", "B", "C"]);
  });

  it("divide em páginas de 24 itens", async () => {
    const pubs = await seed(
      ...Array.from({ length: 13 }, (_, i) =>
        publication({
          title: `#${i}`,
          variants: [{ sku: `TSTP${i}`, coverUrl: null }],
        }),
      ),
    );
    for (const pub of pubs) {
      await mark(pub, pub.source.sku);
      await mark(pub, pub.variants[0]?.sku ?? "");
    }

    const first = await mine();
    const second = await mine({ page: 2 });

    expect(first.total).toBe(26);
    expect(first.totalPages).toBe(2);
    expect(first.items).toHaveLength(24);
    expect(second.items).toHaveLength(2);
    const keys = [...first.items, ...second.items].map(
      (item) => `${item.id}:${item.coverSku}`,
    );
    expect(new Set(keys).size).toBe(26);
  });

  it("busca, filtros e relevância valem", async () => {
    const [anoUm, retorno, superman] = await seedEach(
      publication({ title: "Batman Ano Um", isPreSale: true }),
      publication({ title: "O Retorno do Batman" }),
      publication({ title: "Superman" }),
      publication({ title: "Batman fora da coleção" }),
    );
    for (const pub of [retorno, anoUm, superman]) {
      await mark(pub, pub.source.sku);
    }

    expect(titles(await mine({ text: "batman" }))).toEqual([
      "Batman Ano Um",
      "O Retorno do Batman",
    ]);
    expect(titles(await mine({ preSale: true }))).toEqual(["Batman Ano Um"]);
  });

  it("não mostra as capas tiradas nem as de outro usuário", async () => {
    const [tirada, dela] = await seedEach(
      publication({ title: "Tirada" }),
      publication({ title: "Dela" }),
    );
    await mark(tirada, tirada.source.sku);
    await services.collection.remove(viewer, tirada._id.toHexString());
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
    await mark(dela, dela.source.sku, new Date(), other);

    const page = await mine();

    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
  });

  it("uma Publication apagada some da lista e volta ao ser restaurada", async () => {
    const [doc] = await seedEach(publication({ title: "Volta" }));
    await mark(doc, doc.source.sku);

    await repos.publications.softDelete(doc._id);
    expect(titles(await mine())).toEqual([]);

    await repos.publications.restore(doc._id);
    expect(titles(await mine())).toEqual(["Volta"]);
  });

  it("no escopo catalog, o cartão não tem capa de item", async () => {
    const [doc] = await seedEach(publication({ title: "No Catalog" }));
    await mark(doc, doc.source.sku);

    const { items } = await catalog.searchPublications({
      sort: "recent",
      page: 1,
    });

    expect(items.map(({ coverSku, owned }) => ({ coverSku, owned }))).toEqual([
      { coverSku: null, owned: true },
    ]);
  });

  it("added fora dos escopos pessoais dá validation_failed", async () => {
    await expect(
      catalog.searchPublications({ sort: "added", page: 1 }),
    ).rejects.toMatchObject({ code: "validation_failed" });
  });

  it("filterOptions só oferece as Publisher Collections da lista", async () => {
    const [saga] = await seedEach(
      publication({
        title: "Saga 1",
        publisherCollection: { code: "SAGA", name: "A Saga", number: "1" },
      }),
      publication({
        title: "Outra 1",
        publisherCollection: { code: "OUTRA", name: "Outra", number: "1" },
      }),
    );
    await mark(saga, saga.source.sku);

    expect(await catalog.filterOptions("collection")).toEqual({
      publisherCollections: [
        { code: "SAGA", name: "A Saga", numbered: true, followed: false },
      ],
    });
    expect(
      (await catalog.filterOptions()).publisherCollections.map((c) => c.code),
    ).toEqual(["SAGA", "OUTRA"]);
  });
});

describe("wanted: se quem vê quer alguma capa", () => {
  it("vem nos resumos da lista e de collectionNeighbors, só com os desejos ativos de quem vê", async () => {
    const numbered = (number: string) =>
      publication({
        title: `Quero ${number}`,
        publisherCollection: { code: "QRO", name: "Quero", number },
      });
    const [first, middle, last] = await seedEach(
      numbered("1"),
      numbered("2"),
      numbered("3"),
    );
    await services.wishlist.add(viewer, first._id.toHexString());
    await services.wishlist.add(viewer, last._id.toHexString());
    await services.wishlist.remove(viewer, last._id.toHexString());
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
    await services.wishlist.add(other, middle._id.toHexString());

    const { items } = await catalog.searchPublications({
      sort: "number",
      page: 1,
    });
    const neighbors = await catalog.collectionNeighbors(
      middle._id.toHexString(),
    );

    expect(items.map(({ title, wanted }) => [title, wanted])).toEqual([
      ["Quero 1", true],
      ["Quero 2", false],
      ["Quero 3", false],
    ]);
    expect(neighbors.map(({ title, wanted }) => [title, wanted])).toEqual([
      ["Quero 1", true],
      ["Quero 3", false],
    ]);
  });
});

describe("escopo wishlist: Lista de desejos", () => {
  /** Põe a capa (ou `null`, qualquer capa) na Wishlist de quem vê, no momento dado. */
  const wish = (
    pub: { _id: ObjectId },
    coverSku: string | null,
    addedAt = new Date(),
  ) =>
    repos.wishlistItems.mark(
      { userId: viewer, publicationId: pub._id, coverSku },
      addedAt,
    );

  const wanted = (query: Partial<CatalogQueryInput> = {}) =>
    catalog.searchPublications({
      scope: "wishlist",
      sort: "recent",
      page: 1,
      ...query,
    });

  it("tem um cartão por desejo: qualquer capa mostra a principal, com coverSku nulo, e a específica, a dela", async () => {
    const [qualquer, especifica] = await seedEach(
      publication({
        title: "Qualquer capa",
        releaseDate: "2026-02-01",
        coverUrl: "https://cdn.fake.test/qualquer.webp",
        variants: [{ sku: "TSTQV", coverUrl: null }],
      }),
      publication({
        title: "Capa específica",
        releaseDate: "2026-01-01",
        coverUrl: "https://cdn.fake.test/principal.webp",
        variants: [
          { sku: "TSTEV", coverUrl: "https://cdn.fake.test/variante.webp" },
        ],
      }),
      publication({ title: "Fora da lista" }),
    );
    await services.wishlist.add(viewer, qualquer._id.toHexString());
    await wish(especifica, "TSTEV");

    const page = await wanted();

    expect(page.total).toBe(2);
    expect(
      page.items.map(({ title, coverSku, coverUrl, wanted, owned }) => ({
        title,
        coverSku,
        coverUrl,
        wanted,
        owned,
      })),
    ).toEqual([
      {
        title: "Qualquer capa",
        coverSku: null,
        coverUrl: "https://cdn.fake.test/qualquer.webp",
        wanted: true,
        owned: false,
      },
      {
        title: "Capa específica",
        coverSku: "TSTEV",
        coverUrl: "https://cdn.fake.test/variante.webp",
        wanted: true,
        owned: false,
      },
    ]);
  });

  it("recent põe os lançamentos recentes primeiro, e added, o último desejo", async () => {
    const [a, b, c] = await seedEach(
      publication({ title: "A", releaseDate: "2026-01-01" }),
      publication({ title: "B", releaseDate: "2026-03-01" }),
      publication({ title: "C", releaseDate: "2026-02-01" }),
    );
    await wish(a, null, new Date("2026-05-03"));
    await wish(b, null, new Date("2026-05-01"));
    await wish(c, null, new Date("2026-05-02"));

    expect(titles(await wanted())).toEqual(["B", "C", "A"]);
    expect(titles(await wanted({ sort: "added" }))).toEqual(["A", "C", "B"]);
  });

  it("não mostra os desejos tirados nem os da Collection", async () => {
    const [tirado, tenho] = await seedEach(
      publication({ title: "Tirado" }),
      publication({ title: "Tenho" }),
    );
    await services.wishlist.add(viewer, tirado._id.toHexString());
    await services.wishlist.remove(viewer, tirado._id.toHexString());
    await services.collection.add(viewer, tenho._id.toHexString());

    const page = await wanted();

    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
  });

  it("filterOptions só oferece as Publisher Collections da lista", async () => {
    const [saga, outra] = await seedEach(
      publication({
        title: "Saga 1",
        publisherCollection: { code: "SAGA", name: "A Saga", number: "1" },
      }),
      publication({
        title: "Outra 1",
        publisherCollection: { code: "OUTRA", name: "Outra", number: "1" },
      }),
    );
    await wish(saga, null);
    await services.collection.add(viewer, outra._id.toHexString());

    expect(await catalog.filterOptions("wishlist")).toEqual({
      publisherCollections: [
        { code: "SAGA", name: "A Saga", numbered: true, followed: false },
      ],
    });
  });
});

describe('filtro nextPurchase: "Próxima compra" na Lista de desejos', () => {
  const hex = (doc: { _id: ObjectId } | undefined) => {
    if (!doc) throw new Error("Publication not seeded");
    return doc._id.toHexString();
  };
  const next = (filters: Partial<CatalogQueryInput> = {}) =>
    catalog.searchPublications({
      scope: "wishlist",
      sort: "title",
      page: 1,
      nextPurchase: true,
      ...filters,
    });
  const titlesOf = (page: Awaited<ReturnType<typeof next>>) =>
    page.items.map(({ title }) => title);

  /** Uma Publication da coleção dada, com o título "{nome} {número}". */
  const member = (
    code: string,
    name: string,
    number: string | null,
    overrides: Partial<NewPublication> = {},
  ) =>
    publication({
      title: `${name} ${number ?? "Especial"}`,
      publisherCollection: { code, name, number },
      ...overrides,
    });

  it("é o desejo de menor número de cada coleção, acompanhada ou não, e uma pré-venda pode ser", async () => {
    await seed(
      member("SAGA", "Saga", "1"),
      member("SAGA", "Saga", "2"),
      member("SAGA", "Saga", "3"),
      member("LIGA", "Liga", "7", { isPreSale: true }),
      member("LIGA", "Liga", "8"),
    );
    const [saga1] = await repos.publications.find({ title: "Saga 1" });
    await services.collection.add(viewer, hex(saga1));
    await services.follows.follow(viewer, "SAGA", "all");
    // a Liga não é acompanhada: os desejos dela são marcados um a um
    for (const pub of await repos.publications.find({ title: /^Liga/ })) {
      await services.wishlist.add(viewer, hex(pub));
    }

    const page = await next();

    expect(titlesOf(page)).toEqual(["Liga 7", "Saga 2"]);
    expect(page.total).toBe(2);
  });

  it("deixa de fora os desejos sem coleção ou sem número, e pula um número tirado da Lista de desejos", async () => {
    const [, saga2, , outra1, avulsa] = await seedEach(
      member("SAGA", "Saga", null),
      member("SAGA", "Saga", "2"),
      member("SAGA", "Saga", "3"),
      member("OUTRA", "Outra", "1"),
      publication({ title: "Avulsa" }),
    );
    await services.follows.follow(viewer, "SAGA", "all");
    await services.wishlist.add(viewer, hex(outra1));
    await services.wishlist.add(viewer, hex(avulsa));
    await services.wishlist.remove(viewer, hex(saga2));

    expect(titlesOf(await next())).toEqual(["Outra 1", "Saga 3"]);
  });

  it("a busca e os filtros escolhem as coleções sem mudar a próxima compra de cada uma", async () => {
    await seed(
      member("SAGA", "Saga", "1"),
      member("SAGA", "Saga", "2", { isPreSale: true }),
      member("LIGA", "Liga", "1"),
    );
    await services.follows.follow(viewer, "SAGA", "all");
    await services.follows.follow(viewer, "LIGA", "all");

    // "2" casa com o número da Saga 2, mas a próxima compra da Saga é o 1
    expect(titlesOf(await next({ text: "saga" }))).toEqual(["Saga 1"]);
    expect(titlesOf(await next({ text: "saga 2" }))).toEqual([]);
    expect(titlesOf(await next({ preSale: true }))).toEqual([]);
    expect(titlesOf(await next({ publisherCollection: "LIGA" }))).toEqual([
      "Liga 1",
    ]);
  });

  it("uma Publication desejada por duas capas dá um cartão só", async () => {
    const [saga1] = await seedEach(
      member("SAGA", "Saga", "1", {
        variants: [
          { sku: "TSTNXV1", coverUrl: null },
          { sku: "TSTNXV2", coverUrl: null },
        ],
      }),
    );
    await services.wishlist.add(viewer, hex(saga1), "TSTNXV1");
    await services.wishlist.add(viewer, hex(saga1), "TSTNXV2");
    await services.follows.follow(viewer, "SAGA", "all");

    const page = await next();

    expect(titlesOf(page)).toEqual(["Saga 1"]);
    expect(page.total).toBe(1);
  });

  it("só com desejos sem coleção ou sem número, vem vazia", async () => {
    const [especial, avulsa] = await seedEach(
      member("SAGA", "Saga", null),
      publication({ title: "Avulsa" }),
    );
    await services.wishlist.add(viewer, hex(especial));
    await services.wishlist.add(viewer, hex(avulsa));

    expect(await next()).toMatchObject({ items: [], total: 0 });
  });

  it.each<CatalogScope>([
    "catalog",
    "collection",
  ])("fora do escopo wishlist dá validation_failed: %s", async (scope) => {
    await expect(next({ scope, sort: "title" })).rejects.toMatchObject({
      code: "validation_failed",
    });
  });

  it("no filtro da Lista de desejos, as coleções acompanhadas vêm primeiro, com followed", async () => {
    const [abs, saga, zeta] = await seedEach(
      member("ABS", "Absolute", "1"),
      member("SAGA", "Saga", "1"),
      member("ZETA", "Zeta", "1"),
    );
    for (const pub of [abs, saga, zeta]) {
      await services.wishlist.add(viewer, hex(pub));
    }
    await services.follows.follow(viewer, "ZETA", "all");
    await services.follows.follow(viewer, "SAGA", "all");

    expect(
      (await catalog.filterOptions("wishlist")).publisherCollections,
    ).toEqual([
      { code: "SAGA", name: "Saga", numbered: true, followed: true },
      { code: "ZETA", name: "Zeta", numbered: true, followed: true },
      { code: "ABS", name: "Absolute", numbered: true, followed: false },
    ]);
    const visitor = await services.catalog.filterOptions("catalog", null);
    expect(
      visitor.publisherCollections.map(({ followed }) => followed),
    ).toEqual([false, false, false]);
  });
});
