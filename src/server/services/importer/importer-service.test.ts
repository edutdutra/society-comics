import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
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
}

const URL_ = new URL("https://fake.test/lista");
const NOW = new Date("2026-12-15T12:00:00Z");

function record(overrides: Record<string, unknown> = {}) {
  return {
    sku: "ABC001",
    urlKey: "abc-001",
    title: "Batman Vol. 1",
    ...overrides,
  };
}

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let importer: FakeImporterService;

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
  importer = new FakeImporterService({
    publications: repos.publications,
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
      record({ sku: "ABC002", urlKey: "abc-002", title: "Batman Vol. 2" }),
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
    // sem o intérprete do "Conteúdo original", nenhuma Issue é reconhecida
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
});
