import { type Db, ObjectId } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import { createServices, type Services } from "@/server/services";
import { CatalogService } from "@/server/services/catalog/catalog-service";
import { ImporterService } from "@/server/services/importer/importer-service";

/** Fonte falsa: devolve os registros escritos à mão em cada teste. */
class FakeImporterService extends ImporterService {
  readonly source = "fake";
  records: unknown[] | Error = [];

  canHandle(url: URL) {
    return url.hostname === "fake.test";
  }

  protected async fetchRecords() {
    if (this.records instanceof Error) throw this.records;
    return this.records;
  }

  protected async fetchProducts() {
    return [];
  }
}

const URL_ = new URL("https://fake.test/lista");
const NOW = new Date("2026-12-15T12:00:00Z");

/** Um registro de capa principal; o código-base é o SKU, salvo se informado. */
function record(overrides: Record<string, unknown> = {}) {
  const sku = (overrides.sku as string | undefined) ?? "ABC001";
  return {
    sku,
    code: sku,
    kind: "regular",
    url: `https://fake.test/${sku.toLowerCase()}`,
    title: "Batman Vol. 1",
    ...overrides,
  };
}

/** Uma capa variante (`V…`) ou reimpressão (`R…`) da Publication `code`. */
function variant(code: string, suffix: string, overrides = {}) {
  return record({
    sku: `${code}${suffix}`,
    code,
    kind: "variant",
    ...overrides,
  });
}

function reprint(code: string, suffix: string, overrides = {}) {
  return record({
    sku: `${code}${suffix}`,
    code,
    kind: "reprint",
    ...overrides,
  });
}

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let importer: FakeImporterService;
let services: Services;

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
  importer = new FakeImporterService({
    ...repos,
    follows: services.follows,
    now: () => NOW,
  });
});

async function importRecords(records: unknown[]) {
  importer.records = records;
  return importer.execute(await importer.plan(URL_));
}

describe("ImporterService", () => {
  it("cria uma Publication para cada registro novo e, na importação seguinte, a vê como já existente", async () => {
    const first = await importRecords([
      record({ sku: "ABC001", title: "Batman Vol. 1" }),
      record({ sku: "ABC002", title: "Batman Vol. 2" }),
    ]);

    expect(first.created).toEqual([
      { sku: "ABC001", title: "Batman Vol. 1" },
      { sku: "ABC002", title: "Batman Vol. 2" },
    ]);
    expect(first.existing).toEqual([]);

    const secondPlan = await importer.plan(URL_);
    expect(secondPlan.found).toBe(2);
    expect(secondPlan.toImport).toEqual([]);
    expect(secondPlan.existing).toEqual([
      { sku: "ABC001", title: "Batman Vol. 1" },
      { sku: "ABC002", title: "Batman Vol. 2" },
    ]);
  });

  it("não traz de volta uma Publication apagada do Catalog", async () => {
    await importRecords([record({ sku: "ABC001", title: "Batman Vol. 1" })]);
    const imported = await repos.publications.findOne({
      "source.sku": "ABC001",
    });
    if (!imported) throw new Error("Publication não foi gravada");
    await repos.publications.softDelete(imported._id);

    importer.records = [
      record({ sku: "ABC001", title: "Batman Vol. 1" }),
      record({ sku: "ABC002", title: "Batman Vol. 2" }),
    ];
    const plan = await importer.plan(URL_);

    // já no plano, para a confirmação não contá-la como "a importar"
    expect(plan.existing).toEqual([{ sku: "ABC001", title: "Batman Vol. 1" }]);
    expect(plan.toImport.map(({ record }) => record.sku)).toEqual(["ABC002"]);
  });

  it("importa uma vez só um SKU que a fonte devolve repetido", async () => {
    const report = await importRecords([
      record({ sku: "ABC001", title: "Batman Vol. 1" }),
      record({ sku: "ABC001", title: "Batman Vol. 1" }),
    ]);

    expect(report.created).toEqual([{ sku: "ABC001", title: "Batman Vol. 1" }]);
    expect(report.failures).toEqual([]);
  });

  it("deixa um registro inválido nas falhas e importa os outros", async () => {
    const report = await importRecords([
      record({ sku: "ABC001", title: "" }),
      record({ sku: "ABC002", title: "Batman Vol. 2" }),
    ]);

    expect(report.created).toEqual([{ sku: "ABC002", title: "Batman Vol. 2" }]);
    expect(report.failures).toEqual([
      {
        sku: "ABC001",
        title: undefined,
        code: "validation_failed",
        fields: { title: "too_small" },
      },
    ]);
  });

  it("não grava nada quando a busca na fonte falha", async () => {
    importer.records = new Error("fonte fora do ar");
    await expect(importer.plan(URL_)).rejects.toThrow("fonte fora do ar");

    importer.records = [record({ sku: "ABC001" })];
    const plan = await importer.plan(URL_);
    expect(plan.existing).toEqual([]);
    expect(plan.toImport).toHaveLength(1);
  });

  it("conta como já existente um SKU gravado por outra importação entre o plano e a gravação", async () => {
    importer.records = [
      record({ sku: "ABC001", title: "Batman Vol. 1" }),
      record({ sku: "ABC002", title: "Batman Vol. 2" }),
    ];
    const stalePlan = await importer.plan(URL_);
    await importRecords([record({ sku: "ABC001", title: "Batman Vol. 1" })]);

    const report = await importer.execute(stalePlan);

    expect(report.created).toEqual([{ sku: "ABC002", title: "Batman Vol. 2" }]);
    expect(report.existing).toEqual([
      { sku: "ABC001", title: "Batman Vol. 1" },
    ]);
    expect(report.failures).toEqual([]);
  });

  it("lista no relatório as Publications em pré-venda, as com dados faltando e as pendentes", async () => {
    const report = await importRecords([
      record({
        sku: "ABC001",
        title: "Batman Vol. 1",
        isPreSale: true,
        releaseDate: "2027-01-21",
      }),
      record({
        sku: "ABC002",
        title: "Batman Vol. 2",
        missingFields: ["isbn", "originalContent"],
      }),
    ]);

    expect(report.preSale).toEqual([
      { sku: "ABC001", title: "Batman Vol. 1", releaseDate: "2027-01-21" },
    ]);
    expect(report.missingFields).toEqual([
      {
        sku: "ABC002",
        title: "Batman Vol. 2",
        fields: ["isbn", "originalContent"],
      },
    ]);
    // sem "Conteúdo original", nenhuma Issue é reconhecida
    expect(report.pending).toEqual([
      { sku: "ABC001", title: "Batman Vol. 1", unparsed: [] },
      { sku: "ABC002", title: "Batman Vol. 2", unparsed: [] },
    ]);
  });

  it("grava o preço como a primeira entrada do histórico e o conteúdo original sem HTML", async () => {
    await importRecords([
      record({
        sku: "ABC001",
        price: { cents: 3990, currency: "BRL" },
        originalContentHtml:
          '<p style="margin:0"><i>Batman (2016) 45-50;&nbsp;DC Nation (2018) 0 &amp; mais</i></p>',
      }),
    ]);

    const publication = await repos.publications.findOne({
      "source.sku": "ABC001",
    });
    expect(publication?.prices).toEqual([
      { cents: 3990, currency: "BRL", seenAt: NOW },
    ]);
    expect(publication?.originalContent.text).toBe(
      "Batman (2016) 45-50; DC Nation (2018) 0 & mais",
    );
  });

  it("preserva as quebras de bloco e decodifica qualquer entidade do conteúdo original", async () => {
    await importRecords([
      record({
        sku: "ABC001",
        originalContentHtml:
          "<p>Batman (2016) 1</p><p>World&rsquo;s Finest (2022) 2<br>Ca&ccedil;ador &#99999999;</p>" +
          "<span><i>Nightwing (2019) 84</i></span><span><i>-86</i></span>",
      }),
    ]);

    const publication = await repos.publications.findOne({
      "source.sku": "ABC001",
    });
    expect(publication?.originalContent.text).toBe(
      "Batman (2016) 1\nWorld\u2019s Finest (2022) 2\nCaçador \ufffd\nNightwing (2019) 84-86",
    );
  });

  describe("reimpressões e capas variantes", () => {
    async function publicationsOf(code: string) {
      return repos.publications.find(
        { "source.code": code },
        { withDeleted: true },
      );
    }

    it("grava o código-base, a URL e a Publisher Collection da Publication", async () => {
      await importRecords([
        record({
          sku: "ABC001",
          url: "https://fake.test/batman-vol-1",
          publisherCollection: { code: "ABC", name: "BATMAN", number: "1" },
        }),
        record({ sku: "ABC002", title: "Avulsa" }),
      ]);

      const [withCollection] = await publicationsOf("ABC001");
      expect(withCollection).toMatchObject({
        source: {
          name: "fake",
          code: "ABC001",
          sku: "ABC001",
          url: "https://fake.test/batman-vol-1",
        },
        publisherCollection: { code: "ABC", name: "BATMAN", number: "1" },
        variants: [],
      });
      const [single] = await publicationsOf("ABC002");
      expect(single?.publisherCollection).toBeNull();
    });

    it("guarda a Publisher Collection sem número quando a fonte não o entrega", async () => {
      await importRecords([
        record({ publisherCollection: { code: "ABC", name: "BATMAN" } }),
      ]);

      const [publication] = await publicationsOf("ABC001");
      expect(publication?.publisherCollection).toEqual({
        code: "ABC",
        name: "BATMAN",
        number: null,
      });
    });

    it("vê como já existente a reimpressão de uma Publication do Catalog, sem mudar nada", async () => {
      await importRecords([record({ sku: "ABC001", title: "Batman Vol. 1" })]);
      const [before] = await publicationsOf("ABC001");

      const report = await importRecords([
        reprint("ABC001", "R", { title: "Batman Vol. 1 (reimpressão)" }),
      ]);

      expect(report.created).toEqual([]);
      expect(report.existing).toEqual([
        { sku: "ABC001R", title: "Batman Vol. 1 (reimpressão)" },
      ]);
      expect(await publicationsOf("ABC001")).toEqual([before]);
    });

    it("importa a reimpressão como a Publication quando a original não está no Catalog", async () => {
      const report = await importRecords([reprint("ABC001", "R2")]);

      expect(report.created).toEqual([
        { sku: "ABC001R2", title: "Batman Vol. 1" },
      ]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication?.source).toMatchObject({
        code: "ABC001",
        sku: "ABC001R2",
      });
    });

    it("importa a variante como a Publication quando só ela é conhecida, com a capa dela como principal", async () => {
      await importRecords([
        variant("ABC001", "V", {
          coverUrl: "https://fake.test/capa-variante.webp",
        }),
      ]);

      const [publication] = await publicationsOf("ABC001");
      expect(publication).toMatchObject({
        source: { code: "ABC001", sku: "ABC001V" },
        coverUrl: "https://fake.test/capa-variante.webp",
      });
    });

    it("guarda na Publication a capa variante que chega junto com a principal", async () => {
      const report = await importRecords([
        variant("ABC001", "V", {
          title: "Batman Vol. 1",
          coverUrl: "https://fake.test/capa-v.webp",
        }),
        record({ sku: "ABC001", coverUrl: "https://fake.test/capa.webp" }),
        variant("ABC001", "V2"),
      ]);

      expect(report.created).toEqual([
        { sku: "ABC001", title: "Batman Vol. 1" },
      ]);
      expect(report.variantsAdded).toEqual([
        { sku: "ABC001V", title: "Batman Vol. 1" },
        { sku: "ABC001V2", title: "Batman Vol. 1" },
      ]);
      expect(report.existing).toEqual([]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication).toMatchObject({
        source: { sku: "ABC001" },
        coverUrl: "https://fake.test/capa.webp",
        // na ordem em que chegaram
        variants: [
          { sku: "ABC001V", coverUrl: "https://fake.test/capa-v.webp" },
          { sku: "ABC001V2", coverUrl: null },
        ],
      });
    });

    it("guarda as outras variantes na Publication que nasceu de uma variante", async () => {
      await importRecords([variant("ABC001", "V"), variant("ABC001", "V2")]);

      const [publication] = await publicationsOf("ABC001");
      expect(publication?.source.sku).toBe("ABC001V");
      expect(publication?.variants).toEqual([
        { sku: "ABC001V2", coverUrl: null },
      ]);
    });

    it("acrescenta a variante nova de uma Publication do Catalog sem mudar o resto, e na importação seguinte a vê como já existente", async () => {
      await importRecords([
        record({ sku: "ABC001", title: "Batman Vol. 1" }),
        variant("ABC001", "V"),
      ]);
      const [before] = await publicationsOf("ABC001");
      if (!before) throw new Error("Publication não foi gravada");

      importer.records = [
        record({ sku: "ABC001", title: "Batman Vol. 1" }),
        variant("ABC001", "V"),
        variant("ABC001", "V3", {
          title: "Batman Vol. 1",
          coverUrl: "https://fake.test/capa-v3.webp",
          // os dados da variante não mudam a Publication
          pages: 999,
        }),
      ];
      const plan = await importer.plan(URL_);
      expect(plan.toImport).toEqual([]);
      expect(plan.toAddVariant).toEqual([
        {
          publicationId: before._id,
          sku: "ABC001V3",
          title: "Batman Vol. 1",
          coverUrl: "https://fake.test/capa-v3.webp",
        },
      ]);
      expect(plan.existing).toEqual([
        { sku: "ABC001", title: "Batman Vol. 1" },
        { sku: "ABC001V", title: "Batman Vol. 1" },
      ]);

      const report = await importer.execute(plan);

      expect(report.variantsAdded).toEqual([
        { sku: "ABC001V3", title: "Batman Vol. 1" },
      ]);
      expect(report.created).toEqual([]);
      const [after] = await publicationsOf("ABC001");
      const { variants, updatedAt, ...rest } = after ?? before;
      const { variants: oldVariants, updatedAt: _, ...oldRest } = before;
      expect(rest).toEqual(oldRest);
      expect(variants).toEqual([
        ...oldVariants,
        { sku: "ABC001V3", coverUrl: "https://fake.test/capa-v3.webp" },
      ]);
      expect(updatedAt.getTime()).toBeGreaterThanOrEqual(
        before.updatedAt.getTime(),
      );

      const next = await importer.plan(URL_);
      expect(next.toAddVariant).toEqual([]);
      expect(next.existing.map(({ sku }) => sku)).toEqual([
        "ABC001",
        "ABC001V",
        "ABC001V3",
      ]);
    });

    it("vê como já existente a variante que é a capa de que a Publication nasceu", async () => {
      await importRecords([variant("ABC001", "V")]);

      importer.records = [variant("ABC001", "V")];
      const plan = await importer.plan(URL_);

      expect(plan.toAddVariant).toEqual([]);
      expect(plan.existing.map(({ sku }) => sku)).toEqual(["ABC001V"]);
    });

    it("grava as variantes na Publication que outra importação criou entre o plano e a gravação", async () => {
      importer.records = [record({ sku: "ABC001" }), variant("ABC001", "V")];
      const stalePlan = await importer.plan(URL_);
      await importRecords([record({ sku: "ABC001" })]);

      const report = await importer.execute(stalePlan);

      expect(report.existing).toEqual([
        { sku: "ABC001", title: "Batman Vol. 1" },
      ]);
      expect(report.variantsAdded).toEqual([
        { sku: "ABC001V", title: "Batman Vol. 1" },
      ]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication?.variants.map(({ sku }) => sku)).toEqual(["ABC001V"]);
    });

    it("não repete a variante quando duas importações a acrescentam ao mesmo tempo", async () => {
      await importRecords([record({ sku: "ABC001" })]);
      importer.records = [variant("ABC001", "V")];
      const first = await importer.plan(URL_);
      const second = await importer.plan(URL_);

      const [firstReport, secondReport] = await Promise.all([
        importer.execute(first),
        importer.execute(second),
      ]);

      const [publication] = await publicationsOf("ABC001");
      expect(publication?.variants.map(({ sku }) => sku)).toEqual(["ABC001V"]);
      expect(
        [...firstReport.variantsAdded, ...secondReport.variantsAdded].map(
          ({ sku }) => sku,
        ),
      ).toEqual(["ABC001V"]);
      expect(
        [...firstReport.existing, ...secondReport.existing].map(
          ({ sku }) => sku,
        ),
      ).toEqual(["ABC001V"]);
    });

    it("a capa principal que chega depois assume a Publication que só tinha a variante", async () => {
      let now = new Date("2026-12-01T12:00:00Z");
      importer = new FakeImporterService({
        ...repos,
        follows: services.follows,
        now: () => now,
      });
      await importRecords([
        variant("ABC001", "V", {
          title: "Batman Vol. 1",
          releaseDate: "2026-11-20",
          coverUrl: "https://fake.test/capa-v.webp",
          isbn: "9780000000099",
          price: { cents: 4990, currency: "BRL" },
          originalContentHtml: "Batman (2016) 1",
        }),
        variant("ABC001", "V2", { coverUrl: "https://fake.test/capa-v2.webp" }),
      ]);
      const [before] = await publicationsOf("ABC001");
      if (!before) throw new Error("Publication não foi gravada");

      now = new Date("2026-12-10T12:00:00Z");
      importer.records = [
        record({
          sku: "ABC001",
          title: "Batman: Ano Um",
          url: "https://fake.test/batman-ano-um",
          releaseDate: "2026-11-27",
          coverUrl: "https://fake.test/capa.webp",
          isbn: "9780000000001",
          price: { cents: 5490, currency: "BRL" },
          originalContentHtml:
            "Batman (2016) 1-2; Wayne Family Adventures TPB 1",
        }),
      ];
      const plan = await importer.plan(URL_);
      expect(plan.toImport).toEqual([]);
      expect(plan.existing).toEqual([]);
      expect(plan.toTakeOver).toHaveLength(1);
      expect(plan.toTakeOver[0]).toMatchObject({
        publicationId: before._id,
        record: { sku: "ABC001" },
        pending: true,
      });

      const report = await importer.execute(plan);

      expect(report.takenOver).toEqual([
        { sku: "ABC001", title: "Batman: Ano Um" },
      ]);
      expect(report.created).toEqual([]);
      expect(report.pending).toEqual([
        {
          sku: "ABC001",
          title: "Batman: Ano Um",
          unparsed: ["Wayne Family Adventures TPB 1"],
        },
      ]);
      const all = await publicationsOf("ABC001");
      expect(all).toHaveLength(1);
      const [after] = all;
      expect(after).toMatchObject({
        _id: before._id,
        source: {
          code: "ABC001",
          sku: "ABC001",
          kind: "regular",
          url: "https://fake.test/batman-ano-um",
        },
        title: "Batman: Ano Um",
        releaseDate: "2026-11-27",
        isbn: "9780000000001",
        coverUrl: "https://fake.test/capa.webp",
        // a capa que era a principal vem antes das outras: chegou primeiro
        variants: [
          { sku: "ABC001V", coverUrl: "https://fake.test/capa-v.webp" },
          { sku: "ABC001V2", coverUrl: "https://fake.test/capa-v2.webp" },
        ],
        // o histórico de preço só cresce
        prices: [
          {
            cents: 4990,
            currency: "BRL",
            seenAt: new Date("2026-12-01T12:00:00Z"),
          },
          {
            cents: 5490,
            currency: "BRL",
            seenAt: new Date("2026-12-10T12:00:00Z"),
          },
        ],
        originalContent: {
          text: "Batman (2016) 1-2; Wayne Family Adventures TPB 1",
          unparsed: ["Wayne Family Adventures TPB 1"],
        },
        pending: true,
        createdAt: before.createdAt,
      });
      expect(
        after?.contents.map(
          ({ series, number }) => `${series.title} #${number}`,
        ),
      ).toEqual(["Batman #1", "Batman #2"]);
      // a Issue que já existia é a mesma
      expect(after?.contents[0]?.issueId).toEqual(before.contents[0]?.issueId);

      const next = await importer.plan(URL_);
      expect(next.toTakeOver).toEqual([]);
      expect(next.existing).toEqual([
        { sku: "ABC001", title: "Batman: Ano Um" },
      ]);
    });

    it("a busca passa a achar a Publication pelos dados da capa principal que a assume", async () => {
      const catalog = new CatalogService(repos);
      const search = async (text: string) =>
        (
          await catalog.searchPublications(
            { sort: "recent", page: 1, text },
            new ObjectId(),
          )
        ).items.map((item) => item.title);
      await importRecords([
        variant("ABC001", "V", {
          title: "Coringa Vol. 1",
          isbn: "9780000000099",
        }),
      ]);

      await importRecords([
        record({
          sku: "ABC001",
          title: "Arlequina Especial",
          isbn: "9780000000001",
        }),
      ]);

      expect(await search("arlequina")).toEqual(["Arlequina Especial"]);
      expect(await search("9780000000001")).toEqual(["Arlequina Especial"]);
      expect(await search("coringa")).toEqual([]);
    });

    it("não assume a Publication que veio de uma reimpressão: a principal é a mesma capa", async () => {
      await importRecords([reprint("ABC001", "R", { title: "Reimpressão" })]);

      importer.records = [record({ sku: "ABC001", title: "Principal" })];
      const plan = await importer.plan(URL_);

      expect(plan.toTakeOver).toEqual([]);
      expect(plan.existing).toEqual([{ sku: "ABC001", title: "Principal" }]);
    });

    it("a principal assume a Publication e uma variante nova entra junto, depois da capa antiga", async () => {
      await importRecords([variant("ABC001", "V")]);

      const report = await importRecords([
        variant("ABC001", "V2"),
        record({ sku: "ABC001", title: "Principal" }),
      ]);

      expect(report.takenOver).toEqual([{ sku: "ABC001", title: "Principal" }]);
      expect(report.variantsAdded).toEqual([
        { sku: "ABC001V2", title: "Batman Vol. 1" },
      ]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication?.source.sku).toBe("ABC001");
      expect(publication?.variants.map(({ sku }) => sku)).toEqual([
        "ABC001V",
        "ABC001V2",
      ]);
    });

    it("conta como já existente a principal quando outra importação assumiu a Publication depois do plano", async () => {
      await importRecords([variant("ABC001", "V")]);
      importer.records = [record({ sku: "ABC001", title: "Principal" })];
      const stalePlan = await importer.plan(URL_);
      await importRecords([record({ sku: "ABC001", title: "Principal" })]);

      const report = await importer.execute(stalePlan);

      expect(report.takenOver).toEqual([]);
      expect(report.existing).toEqual([{ sku: "ABC001", title: "Principal" }]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication?.variants.map(({ sku }) => sku)).toEqual(["ABC001V"]);
      expect(publication?.prices).toHaveLength(0);
    });

    it("mantém o que a fonte não entregou da capa principal, menos o ISBN e a capa, que são dela", async () => {
      await importRecords([
        variant("ABC001", "V", {
          releaseDate: "2026-11-20",
          pages: 148,
          authors: ["Fulana"],
          isbn: "9780000000099",
          coverUrl: "https://fake.test/capa-v.webp",
          originalContentHtml: "Batman (2016) 1",
        }),
      ]);

      await importRecords([
        record({
          sku: "ABC001",
          title: "Principal",
          binding: "Capa dura",
          missingFields: [
            "releaseDate",
            "pages",
            "authors",
            "isbn",
            "coverUrl",
            "originalContent",
          ],
        }),
      ]);

      const [publication] = await publicationsOf("ABC001");
      expect(publication).toMatchObject({
        title: "Principal",
        binding: "Capa dura",
        releaseDate: "2026-11-20",
        pages: 148,
        authors: ["Fulana"],
        isbn: null,
        coverUrl: null,
        variants: [
          { sku: "ABC001V", coverUrl: "https://fake.test/capa-v.webp" },
        ],
        originalContent: { text: "Batman (2016) 1", unparsed: [] },
        pending: false,
        // o que a Publication já tinha deixa de faltar
        missingFields: ["isbn", "coverUrl"],
      });
      expect(publication?.contents.map(({ number }) => number)).toEqual(["1"]);
    });

    it("assume a Publication uma vez só quando duas importações recebem a principal ao mesmo tempo", async () => {
      await importRecords([variant("ABC001", "V")]);
      importer.records = [
        record({ sku: "ABC001", price: { cents: 5490, currency: "BRL" } }),
      ];
      const first = await importer.plan(URL_);
      const second = await importer.plan(URL_);

      const reports = await Promise.all([
        importer.execute(first),
        importer.execute(second),
      ]);

      expect(reports.flatMap(({ takenOver }) => takenOver)).toHaveLength(1);
      expect(reports.flatMap(({ existing }) => existing)).toEqual([
        { sku: "ABC001", title: "Batman Vol. 1" },
      ]);
      const [publication] = await publicationsOf("ABC001");
      expect(publication?.prices).toHaveLength(1);
      expect(publication?.variants.map(({ sku }) => sku)).toEqual(["ABC001V"]);
    });

    it("não perde a variante acrescentada enquanto a principal assume a Publication", async () => {
      await importRecords([variant("ABC001", "V")]);
      importer.records = [record({ sku: "ABC001" })];
      const takeOver = await importer.plan(URL_);
      const [publication] = await publicationsOf("ABC001");
      if (!publication) throw new Error("Publication não foi gravada");

      await Promise.all([
        importer.execute(takeOver),
        repos.publications.addVariant(publication._id, {
          sku: "ABC001V3",
          coverUrl: null,
        }),
      ]);

      const [after] = await publicationsOf("ABC001");
      expect(after?.source.sku).toBe("ABC001");
      expect(after?.variants.map(({ sku }) => sku).sort()).toEqual([
        "ABC001V",
        "ABC001V3",
      ]);
    });

    it("não assume uma Publication apagada", async () => {
      await importRecords([variant("ABC001", "V")]);
      const [imported] = await publicationsOf("ABC001");
      if (!imported) throw new Error("Publication não foi gravada");
      await repos.publications.softDelete(imported._id);

      importer.records = [record({ sku: "ABC001" })];
      const plan = await importer.plan(URL_);

      expect(plan.toTakeOver).toEqual([]);
      expect(plan.existing).toEqual([
        { sku: "ABC001", title: "Batman Vol. 1" },
      ]);
    });

    it("cria uma Publication só, a partir da principal, de um grupo com principal, reimpressão e variante", async () => {
      importer.records = [
        variant("ABC001", "V2", { title: "Variante" }),
        reprint("ABC001", "R", { title: "Reimpressão" }),
        record({ sku: "ABC001", title: "Principal" }),
        reprint("ABC002", "R", { title: "Outra reimpressão" }),
        variant("ABC002", "V", { title: "Outra variante" }),
      ];
      const plan = await importer.plan(URL_);
      // nada daquele código está no Catalog ainda
      expect(plan.existing).toEqual([]);

      const report = await importer.execute(plan);

      expect(report.created).toEqual([
        { sku: "ABC001", title: "Principal" },
        { sku: "ABC002R", title: "Outra reimpressão" },
      ]);
      expect(report.variantsAdded).toEqual([
        { sku: "ABC001V2", title: "Variante" },
        { sku: "ABC002V", title: "Outra variante" },
      ]);
      // a outra reimpressão é a Publication que acabou de ser criada
      expect(report.existing).toEqual([
        { sku: "ABC001R", title: "Reimpressão" },
      ]);
      expect(report.failures).toEqual([]);
      const [first] = await publicationsOf("ABC001");
      expect(first?.variants.map(({ sku }) => sku)).toEqual(["ABC001V2"]);
      const [second] = await publicationsOf("ABC002");
      expect(second?.variants.map(({ sku }) => sku)).toEqual(["ABC002V"]);
    });

    it.each([
      ["a principal", record({ sku: "ABC001" })],
      ["uma reimpressão", reprint("ABC001", "R")],
      ["uma variante", variant("ABC001", "V")],
    ])("vê como já existente %s de uma Publication apagada", async (_, item) => {
      await importRecords([record({ sku: "ABC001" })]);
      const [imported] = await publicationsOf("ABC001");
      if (!imported) throw new Error("Publication não foi gravada");
      await repos.publications.softDelete(imported._id);

      importer.records = [item];
      const plan = await importer.plan(URL_);

      expect(plan.toImport).toEqual([]);
      expect(plan.existing).toEqual([
        { sku: item.sku, title: "Batman Vol. 1" },
      ]);
    });

    it("conta como já existente a Publication que outra importação gravou entre o plano e a gravação, mesmo por outro SKU", async () => {
      importer.records = [reprint("ABC001", "R")];
      const stalePlan = await importer.plan(URL_);
      await importRecords([record({ sku: "ABC001" })]);

      const report = await importer.execute(stalePlan);

      expect(report.created).toEqual([]);
      expect(report.existing).toEqual([
        { sku: "ABC001R", title: "Batman Vol. 1" },
      ]);
      expect(report.failures).toEqual([]);
    });
  });

  describe("Issues e Series do Conteúdo original", () => {
    async function publication(sku: string) {
      const found = await repos.publications.findOne({ "source.sku": sku });
      if (!found) throw new Error(`Publication ${sku} não foi gravada`);
      return found;
    }

    /** As Issues da Publication como `Título (ano) #número`. */
    async function contentsOf(sku: string) {
      const { contents } = await publication(sku);
      return contents.map(
        ({ series, number }) =>
          `${series.title} (${series.startYear ?? "?"}) #${number ?? "-"}`,
      );
    }

    it("cria as Series e as Issues, e a Publication as embute iguais à fonte", async () => {
      const report = await importRecords([
        record({
          sku: "ABC001",
          originalContentHtml: "Batman (2016) 45-46; DC Nation (2018) 0",
        }),
      ]);

      expect(report.pending).toEqual([]);
      expect(await contentsOf("ABC001")).toEqual([
        "Batman (2016) #45",
        "Batman (2016) #46",
        "DC Nation (2018) #0",
      ]);

      const { contents, pending } = await publication("ABC001");
      expect(pending).toBe(false);
      for (const ref of contents) {
        const issue = await repos.issues.findById(ref.issueId);
        expect(issue).toMatchObject({ number: ref.number, series: ref.series });
        const series = await repos.series.findById(ref.series._id);
        expect(series).toMatchObject({
          _id: ref.series._id,
          title: ref.series.title,
          startYear: ref.series.startYear,
        });
      }
      const series = await repos.series.find({}, { sort: { key: 1 } });
      expect(series.map(({ key, aliases }) => ({ key, aliases }))).toEqual([
        { key: "batman|2016", aliases: [] },
        { key: "dc nation|2018", aliases: [] },
      ]);
    });

    it("liga à mesma Issue duas Publications que a citam, sem duplicar a Series", async () => {
      await importRecords([
        record({ sku: "ABC001", originalContentHtml: "Batman (2016) 1-2" }),
        record({ sku: "ABC002", originalContentHtml: "BATMAN (2016) 2-3" }),
      ]);
      await importRecords([
        record({ sku: "ABC003", originalContentHtml: "Batman (2016) 3" }),
      ]);

      const first = await publication("ABC001");
      const second = await publication("ABC002");
      const third = await publication("ABC003");
      expect(second.contents[0]?.issueId).toEqual(first.contents[1]?.issueId);
      expect(third.contents[0]?.issueId).toEqual(second.contents[1]?.issueId);
      expect(await repos.series.find({})).toHaveLength(1);
      expect(await repos.issues.find({})).toHaveLength(3);
      // a Series guarda o título como apareceu na primeira vez
      expect(await contentsOf("ABC002")).toEqual([
        "Batman (2016) #2",
        "Batman (2016) #3",
      ]);
    });

    it("guarda as Issues na ordem do texto, sem repetição", async () => {
      await importRecords([
        record({
          sku: "ABC001",
          originalContentHtml:
            "Robin (2021) 2, 1; Batman: The World; Robin (2021) 1",
        }),
      ]);

      expect(await contentsOf("ABC001")).toEqual([
        "Robin (2021) #2",
        "Robin (2021) #1",
        "Batman: The World (?) #-",
      ]);
    });

    it("deixa pendente a Publication com um trecho não interpretado, com as Issues que reconheceu", async () => {
      const report = await importRecords([
        record({
          sku: "ABC001",
          title: "Batman Vol. 1",
          originalContentHtml: "Batman (2016) 1; Wayne Family Adventures TPB 1",
        }),
      ]);

      expect(report.pending).toEqual([
        {
          sku: "ABC001",
          title: "Batman Vol. 1",
          unparsed: ["Wayne Family Adventures TPB 1"],
        },
      ]);
      expect(await contentsOf("ABC001")).toEqual(["Batman (2016) #1"]);
      expect((await publication("ABC001")).originalContent).toEqual({
        text: "Batman (2016) 1; Wayne Family Adventures TPB 1",
        unparsed: ["Wayne Family Adventures TPB 1"],
      });
    });

    it("deixa pendente a Publication com o Conteúdo original vazio ou ausente", async () => {
      const report = await importRecords([
        record({
          sku: "ABC001",
          title: "Vazio",
          originalContentHtml: "<p> </p>",
        }),
        record({ sku: "ABC002", title: "Ausente" }),
      ]);

      expect(report.pending).toEqual([
        { sku: "ABC001", title: "Vazio", unparsed: [] },
        { sku: "ABC002", title: "Ausente", unparsed: [] },
      ]);
      expect((await publication("ABC002")).originalContent.text).toBeNull();
      expect(await repos.issues.find({})).toEqual([]);
    });

    it("põe nas falhas, e não em já existentes, um erro de chave duplicada que não é do SKU", async () => {
      await importRecords([
        record({ sku: "ABC001", originalContentHtml: "Batman (2016) 1" }),
      ]);
      const [issue] = await repos.issues.find({});
      if (!issue) throw new Error("Issue não foi gravada");
      // a Issue apagada ainda ocupa o índice único de (Series, número)
      await repos.issues.softDelete(issue._id);

      const report = await importRecords([
        record({
          sku: "ABC002",
          title: "Batman Vol. 2",
          originalContentHtml: "Batman (2016) 1",
        }),
      ]);

      expect(report.existing).toEqual([]);
      expect(report.created).toEqual([]);
      expect(report.failures).toEqual([
        { sku: "ABC002", title: "Batman Vol. 2", code: "internal_error" },
      ]);
    });

    it("não cria Series com nome em português: o trecho fica não interpretado e a Publication, pendente", async () => {
      const report = await importRecords([
        record({
          sku: "ABC001",
          title: "Superman Vol. 1",
          originalContentHtml:
            "Superman (1987) 1; As Aventuras Do Superman (1987) 424-425",
        }),
      ]);

      expect(report.pending).toEqual([
        {
          sku: "ABC001",
          title: "Superman Vol. 1",
          unparsed: ["As Aventuras Do Superman (1987) 424-425"],
        },
      ]);
      expect(await contentsOf("ABC001")).toEqual(["Superman (1987) #1"]);
      const series = await repos.series.find({});
      expect(series.map(({ key }) => key)).toEqual(["superman|1987"]);
    });

    it("reconhece pela Series Alias a Series de um nome em português", async () => {
      await repos.series.create({
        key: "adventures of superman|1987",
        title: "Adventures of Superman",
        startYear: 1987,
        aliases: ["as aventuras do superman|1987"],
      });

      const report = await importRecords([
        record({
          sku: "ABC001",
          originalContentHtml:
            "As Aventuras do Superman (1987) 424-425; Adventures of Superman (1987) 425",
        }),
      ]);

      expect(report.pending).toEqual([]);
      expect(await contentsOf("ABC001")).toEqual([
        "Adventures of Superman (1987) #424",
        "Adventures of Superman (1987) #425",
      ]);
      expect(await repos.series.find({})).toHaveLength(1);
    });

    it("mostra no plano as Series que já existem e as que serão criadas, sem gravar nada", async () => {
      await importRecords([
        record({ sku: "ABC001", originalContentHtml: "Batman (2016) 1" }),
      ]);
      importer.records = [
        record({
          sku: "ABC002",
          originalContentHtml: "Batman (2016) 2; Robin (2021) 1",
        }),
      ];

      const plan = await importer.plan(URL_);

      const [batman] = await repos.series.find({});
      expect(plan.toImport[0]?.contents).toEqual([
        {
          series: {
            id: batman?._id,
            key: "batman|2016",
            title: "Batman",
            startYear: 2016,
          },
          number: "2",
        },
        {
          series: { key: "robin|2021", title: "Robin", startYear: 2021 },
          number: "1",
        },
      ]);
      expect(plan.toImport[0]?.pending).toBe(false);
      expect(await repos.series.find({})).toHaveLength(1);
    });
  });
});

describe("desejos de quem acompanha a coleção da editora", () => {
  /** Um User ativo novo. */
  async function user(name: string) {
    return repos.users.create({
      email: `${name}@example.com`,
      status: "active",
      role: "member",
      googleId: `g-${name}`,
      name,
      avatarUrl: null,
      lastAttemptAt: null,
    });
  }

  /** Um número de "A Saga Inventada" (código `SAGA`). */
  function sagaRecord(number: string) {
    return record({
      sku: `SAGA00${number}`,
      title: `A Saga Inventada ${number}`,
      publisherCollection: { code: "SAGA", name: "A Saga Inventada", number },
    });
  }

  /** Os SKUs das Publications que o User deseja, todos por qualquer capa. */
  async function wishedSkus(userId: ObjectId) {
    const wishes = await repos.wishlistItems.find({ userId });
    expect(wishes.every((wish) => wish.coverSku === null)).toBe(true);
    const pubs = await repos.publications.find({
      _id: { $in: wishes.map((wish) => wish.publicationId) },
    });
    return pubs.map((pub) => pub.source.sku).sort();
  }

  it("uma Publication nova de uma coleção acompanhada entra na Lista de desejos de cada User que acompanha", async () => {
    const [ana, bia] = [await user("ana"), await user("bia")];
    await importRecords([sagaRecord("1")]);
    await services.follows.follow(ana._id, "SAGA", "next");
    await services.follows.follow(bia._id, "SAGA", "all");

    await importRecords([sagaRecord("1"), sagaRecord("2")]);

    expect(await wishedSkus(ana._id)).toEqual(["SAGA001", "SAGA002"]);
    expect(await wishedSkus(bia._id)).toEqual(["SAGA001", "SAGA002"]);
  });

  it("quem deixou de acompanhar, ou nunca acompanhou, não ganha o desejo", async () => {
    const [ana, bia] = [await user("ana"), await user("bia")];
    await importRecords([sagaRecord("1")]);
    await services.follows.follow(ana._id, "SAGA", "all");
    await services.follows.unfollow(ana._id, "SAGA");

    await importRecords([sagaRecord("2")]);

    expect(await wishedSkus(ana._id)).toEqual(["SAGA001"]);
    expect(await wishedSkus(bia._id)).toEqual([]);
  });

  it("uma Publication que já existia, ou sem coleção da editora, não gera desejos", async () => {
    const ana = await user("ana");
    await importRecords([sagaRecord("1")]);
    await services.follows.follow(ana._id, "SAGA", "all");
    const [first] = await repos.wishlistItems.find({ userId: ana._id });
    if (first)
      await services.wishlist.remove(
        ana._id,
        first.publicationId.toHexString(),
      );

    const report = await importRecords([
      sagaRecord("1"),
      record({ sku: "AVULSA1", title: "Avulsa" }),
    ]);

    expect(report.created.map(({ sku }) => sku)).toEqual(["AVULSA1"]);
    // o desejo tirado não volta com a reimportação
    expect(await wishedSkus(ana._id)).toEqual([]);
  });

  it("uma falha ao criar os desejos não muda o relatório da importação", async () => {
    const failing = new FakeImporterService({
      ...repos,
      follows: {
        wishNewPublications: async () => {
          throw new Error("banco fora do ar");
        },
      },
      now: () => NOW,
    });
    failing.records = [sagaRecord("1")];

    const report = await failing.execute(await failing.plan(URL_));

    expect(report).toMatchObject({
      created: [{ sku: "SAGA001", title: "A Saga Inventada 1" }],
      existing: [],
      failures: [],
    });
    expect(
      await repos.publications.findOne({ "source.sku": "SAGA001" }),
    ).not.toBeNull();
  });
});
