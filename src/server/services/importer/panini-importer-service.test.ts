import type { Db } from "mongodb";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { z } from "zod";
import { startTestMongo } from "@/server/db/test-db";
import { BadRequestError } from "@/server/errors";
import { createRepositories, type Repositories } from "@/server/repositories";
import { ImportRecordSchema } from "@/server/schemas/importer/import-record";
import { PaniniImporterService } from "@/server/services/importer/panini-importer-service";

// as pausas de cortesia com a Panini não valem para o cliente falso
vi.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));

/** As importações destes testes não acompanham coleções. */
const NO_FOLLOWS = { wishNewPublications: async () => {} };

const parse = (url: string) => PaniniImporterService.parseUrl(new URL(url));

const NO_FILTERS = { attributes: {} };

/** O alvo de um caminho (produto ou categoria) com os filtros dados e os ignorados. */
const pathTarget = (
  path: string,
  filters: object,
  ignored: { param: string; value: string }[] = [],
) => ({
  kind: "path",
  path,
  filters: { attributes: {}, ...filters },
  ignored,
});

describe("PaniniImporterService.parseUrl", () => {
  it("lê a URL de um produto como o caminho a resolver na Panini", () => {
    expect(parse("https://panini.com.br/absolute-batman-01")).toEqual({
      kind: "path",
      path: "absolute-batman-01",
      filters: NO_FILTERS,
      ignored: [],
    });
  });

  it.each([
    "https://panini.com.br/absolute-batman-01/",
    "https://www.panini.com.br/absolute-batman-01?utm_source=instagram&utm_medium=social",
    "https://panini.com.br/absolute-batman-01/?gclid=abc&fbclid=def",
  ])("ignora a barra final e os parâmetros de rastreio em %s", (url) => {
    expect(parse(url)).toEqual({
      kind: "path",
      path: "absolute-batman-01",
      filters: NO_FILTERS,
      ignored: [],
    });
  });

  it("mantém o caminho de categoria antes do produto, para a Panini resolver", () => {
    expect(
      parse("https://panini.com.br/dc-comics/outros/absolute-batman-01"),
    ).toEqual({
      kind: "path",
      path: "dc-comics/outros/absolute-batman-01",
      filters: NO_FILTERS,
      ignored: [],
    });
  });

  it("lê uma categoria e uma subcategoria, sem filtros", () => {
    expect(parse("https://panini.com.br/dc-comics")).toEqual(
      pathTarget("dc-comics", {}),
    );
    expect(parse("https://panini.com.br/dc-comics/universo-batman/")).toEqual(
      pathTarget("dc-comics/universo-batman", {}),
    );
  });

  it("lê os filtros de valor único", () => {
    expect(
      parse(
        "https://panini.com.br/dc-comics/universo-batman?year=2025&month=Janeiro&binding_description=Capa+dura" +
          "&editorial=DC+Comics&age_range_description=12+anos&publication_type_description=Revistas+Peri%C3%B3dicas" +
          "&collection=A+SAGA+DO+BATMAN",
      ),
    ).toEqual(
      pathTarget("dc-comics/universo-batman", {
        attributes: {
          year: ["2025"],
          month: ["Janeiro"],
          binding_description: ["Capa dura"],
          editorial: ["DC Comics"],
          age_range_description: ["12 anos"],
          publication_type_description: ["Revistas Periódicas"],
          collection: ["A SAGA DO BATMAN"],
        },
      }),
    );
  });

  it("lê os filtros de valor múltiplo e o preço", () => {
    expect(
      parse(
        "https://panini.com.br/dc-comics?binding_description%5B0%5D=Capa+dura&binding_description%5B1%5D=Canoa" +
          "&year%5B0%5D=2024&year%5B1%5D=2025&price=20-50",
      ),
    ).toEqual(
      pathTarget("dc-comics", {
        attributes: {
          binding_description: ["Capa dura", "Canoa"],
          year: ["2024", "2025"],
        },
        price: { from: "20", to: "50" },
      }),
    );
  });

  it("ignora a página, a ordenação, o tamanho da página e o rastreio", () => {
    expect(
      parse(
        "https://panini.com.br/dc-comics?p=3&product_list_order=price&product_list_dir=desc" +
          "&product_list_limit=36&year=2025&utm_campaign=x&gclid=y&fbclid=z",
      ),
    ).toEqual(pathTarget("dc-comics", { attributes: { year: ["2025"] } }));
  });

  it("fica com o último valor de um parâmetro simples repetido, como o site", () => {
    expect(
      parse("https://panini.com.br/dc-comics?year=2024&year=2025"),
    ).toEqual(pathTarget("dc-comics", { attributes: { year: ["2025"] } }));
  });

  it.each([
    ["100-", { from: "100" }],
    ["0-19.99", { from: "0", to: "19.99" }],
  ])("lê a faixa de preço %s", (price, expected) => {
    expect(parse(`https://panini.com.br/dc-comics?price=${price}`)).toEqual(
      pathTarget("dc-comics", { price: expected }),
    );
  });

  it("ignora um filtro conhecido sem valor", () => {
    expect(parse("https://panini.com.br/dc-comics?year=&month=")).toEqual(
      pathTarget("dc-comics", {}),
    );
  });

  it("lê a busca com os filtros", () => {
    expect(
      parse(
        "https://panini.com.br/catalogsearch/result/?q=batman+absolute&year=2025&p=2",
      ),
    ).toEqual({
      kind: "search",
      query: "batman absolute",
      filters: { attributes: { year: ["2025"] } },
      ignored: [],
    });
  });

  it.each([
    [
      "author",
      "Scott Snyder",
      "https://panini.com.br/dc-comics?author=Scott+Snyder",
    ],
    ["price", "barato", "https://panini.com.br/dc-comics?price=barato"],
    ["q", "batman", "https://panini.com.br/dc-comics?q=batman"],
    ["author", "", "https://panini.com.br/dc-comics?author="],
    [
      "author",
      "Scott Snyder",
      "https://panini.com.br/dc-comics?author%5B0%5D=Scott+Snyder",
    ],
    ["price", "-", "https://panini.com.br/dc-comics?price=-"],
  ])("ignora o parâmetro %s=%s, que não sabe traduzir, e o lista", (param, value, url) => {
    expect(parse(url)).toEqual(pathTarget("dc-comics", {}, [{ param, value }]));
  });

  it("aplica os filtros que conhece mesmo com um que ignora", () => {
    expect(
      parse(
        "https://panini.com.br/dc-comics?year=2025&author=Scott+Snyder&month=Maio",
      ),
    ).toEqual(
      pathTarget(
        "dc-comics",
        { attributes: { year: ["2025"], month: ["Maio"] } },
        [{ param: "author", value: "Scott Snyder" }],
      ),
    );
  });

  it("recusa a busca sem texto", () => {
    expect(() =>
      parse("https://panini.com.br/catalogsearch/result/?year=2025"),
    ).toThrow(expect.objectContaining({ code: "import_url_unsupported" }));
  });

  it("recusa a página inicial", () => {
    expect(() => parse("https://panini.com.br/")).toThrow(
      expect.objectContaining({
        constructor: BadRequestError,
        code: "import_url_unsupported",
      }),
    );
  });
});

type Attribute = {
  code: string;
  value?: string;
  selected_options?: { label: string }[];
};

function product(attributes: Attribute[] | null, price = 49.9) {
  return {
    sku: "ABCDE001",
    name: "Herói Exemplo Vol. 01",
    url_key: "heroi-exemplo-vol-01",
    price_range: {
      minimum_price: { regular_price: { value: price, currency: "BRL" } },
    },
    custom_attributesV2: attributes && { items: attributes, errors: [] },
  };
}

const ALL_ATTRIBUTES: Attribute[] = [
  { code: "isbn", value: "9780000000001" },
  { code: "collection_code", value: "ABCDE" },
  { code: "collection", value: "HEROI EXEMPLO" },
  { code: "number", value: "1" },
  { code: "pages", value: "148" },
  { code: "binding_description", selected_options: [{ label: "Capa dura" }] },
  { code: "release_date", value: "2027-01-21" },
  {
    code: "author",
    selected_options: [{ label: "Fulana de Tal" }, { label: "Beltrano" }],
  },
  { code: "editorial", selected_options: [{ label: "DC Comics" }] },
  { code: "is_pre_sale", value: "1" },
  { code: "erp_product_type", value: "pre_sale" },
  {
    code: "cloudimage_base_image_full",
    value: "https://cdn.example.test/capa.webp",
  },
  { code: "product_contains", value: "<p><i>Exemplo (2020) 1-6</i></p>" },
  { code: "short_description", value: "<p>sinopse que não entra</p>" },
];

describe("PaniniImporterService.toRecord", () => {
  it("converte um produto completo no registro de importação, com o preço em centavos", () => {
    expect(
      PaniniImporterService.toRecord(product(ALL_ATTRIBUTES, 199.9)),
    ).toEqual({
      sku: "ABCDE001",
      code: "ABCDE001",
      kind: "regular",
      url: "https://panini.com.br/heroi-exemplo-vol-01",
      title: "Herói Exemplo",
      isbn: "9780000000001",
      publisherCollection: {
        code: "ABCDE",
        name: "Herói Exemplo",
        number: "1",
      },
      pages: 148,
      binding: "Capa dura",
      releaseDate: "2027-01-21",
      authors: ["Fulana de Tal", "Beltrano"],
      editorial: "DC Comics",
      isPreSale: true,
      coverUrl: "https://cdn.example.test/capa.webp",
      price: { cents: 19990, currency: "BRL" },
      originalContentHtml: "<p><i>Exemplo (2020) 1-6</i></p>",
      missingFields: [],
    });
  });

  it('trata a encadernação "Não disponível" como ausente', () => {
    const record = PaniniImporterService.toRecord(
      product([
        {
          code: "binding_description",
          selected_options: [{ label: "Não disponível" }],
        },
      ]),
    );
    expect(record.binding).toBeUndefined();
  });

  it.each([
    [{ is_pre_sale: "1", erp_product_type: "simple" }, true],
    [{ is_pre_sale: "0", erp_product_type: "pre_sale" }, true],
    [{ is_pre_sale: "0", erp_product_type: "simple" }, false],
  ])("marca pré-venda por qualquer um dos dois atributos: %o", (values, expected) => {
    const record = PaniniImporterService.toRecord(
      product(Object.entries(values).map(([code, value]) => ({ code, value }))),
    );
    expect(record.isPreSale).toBe(expected);
  });

  it("lista em missingFields o que os atributos trariam quando a Panini não os entrega", () => {
    expect(PaniniImporterService.toRecord(product(null, 39.9))).toEqual({
      sku: "ABCDE001",
      code: "ABCDE001",
      kind: "regular",
      url: "https://panini.com.br/heroi-exemplo-vol-01",
      title: "Herói Exemplo Vol. 01",
      authors: [],
      isPreSale: false,
      price: { cents: 3990, currency: "BRL" },
      missingFields: [
        "isbn",
        "publisherCollection",
        "pages",
        "binding",
        "releaseDate",
        "authors",
        "editorial",
        "isPreSale",
        "coverUrl",
        "originalContent",
      ],
    });
  });

  it("usa os atributos recuperados em partes e lista em missingFields só o que não voltou", () => {
    const items = ALL_ATTRIBUTES.filter(
      ({ code }) =>
        !["isbn", "number", "author", "product_contains"].includes(code),
    );

    const record = PaniniImporterService.toRecord(
      { ...product(null), name: "Herói Exemplo" },
      { items, complete: false },
    );

    expect(record).toMatchObject({
      publisherCollection: { code: "ABCDE", name: "Herói Exemplo" },
      pages: 148,
      binding: "Capa dura",
      releaseDate: "2027-01-21",
      editorial: "DC Comics",
      isPreSale: true,
      coverUrl: "https://cdn.example.test/capa.webp",
      authors: [],
      missingFields: ["isbn", "authors", "originalContent"],
    });
    expect(record.publisherCollection?.number).toBeUndefined();
    expect(record.isbn).toBeUndefined();
    expect(record.originalContentHtml).toBeUndefined();
  });

  it("conta como faltando um campo de que só parte dos atributos voltou", () => {
    const items = ALL_ATTRIBUTES.filter(
      ({ code }) => code !== "collection_code",
    );

    const record = PaniniImporterService.toRecord(product(null), {
      items,
      complete: false,
    });

    expect(record.publisherCollection).toBeUndefined();
    expect(record.missingFields).toEqual(["publisherCollection"]);
  });

  it("com todas as partes de volta, não conta como faltando o que o produto não tem", () => {
    const items = ALL_ATTRIBUTES.filter(({ code }) => code !== "isbn");

    const record = PaniniImporterService.toRecord(product(null), {
      items,
      complete: true,
    });

    expect(record.isbn).toBeUndefined();
    expect(record.missingFields).toEqual([]);
  });

  it("põe em missingFields um atributo que veio num formato ilegível", () => {
    const record = PaniniImporterService.toRecord(
      product([
        { code: "pages", value: "0" },
        { code: "release_date", value: "em breve" },
        { code: "isbn", value: "9780000000001" },
      ]),
    );
    expect(record.pages).toBeUndefined();
    expect(record.releaseDate).toBeUndefined();
    expect(record.isbn).toBe("9780000000001");
    expect(record.missingFields).toEqual(["pages", "releaseDate"]);
  });

  describe("título e Publisher Collection", () => {
    const record = (name: string, number?: string) =>
      PaniniImporterService.toRecord({
        ...product([
          { code: "collection_code", value: "ABCDE" },
          { code: "collection", value: "NOME INTERNO N.01" },
          ...(number === undefined ? [] : [{ code: "number", value: number }]),
        ]),
        name,
      });

    it.each([
      [
        "Absolute Caçador De Marte 01",
        "1",
        "Absolute Caçador De Marte",
        "Absolute Caçador De Marte",
        "1",
      ],
      ["Batman (2025) 16", "16", "Batman (2025)", "Batman (2025)", "16"],
      [
        "Batman: Silêncio 2 - 02",
        "2",
        "Batman: Silêncio 2",
        "Batman: Silêncio 2",
        "2",
      ],
      [
        "A Saga Do Batman Vol. 15/71",
        "71",
        "A Saga Do Batman",
        "A Saga Do Batman",
        "71",
      ],
      [
        "A Saga Da Liga Da Justiça 01/24",
        "24",
        "A Saga Da Liga Da Justiça",
        "A Saga Da Liga Da Justiça",
        "24",
      ],
      [
        "Grandes Heróis DC: Os Novos 52 Vol. 10 - Superman: Qual O Preço Do Amanhã?",
        "10",
        "Grandes Heróis DC: Os Novos 52 - Superman: Qual O Preço Do Amanhã?",
        "Grandes Heróis DC: Os Novos 52",
        "10",
      ],
      [
        "Sandman Apresenta Vol. 6: Garotos Detetives Mortos",
        "6",
        "Sandman Apresenta: Garotos Detetives Mortos",
        "Sandman Apresenta",
        "6",
      ],
    ])("%s: o título perde a numeração e a coleção é o nome antes dela", (name, number, title, collection, expected) => {
      expect(record(name, number)).toMatchObject({
        title,
        publisherCollection: {
          code: "ABCDE",
          name: collection,
          number: expected,
        },
      });
    });

    it("sem o número da Panini, usa o do título e não o conta como faltando", () => {
      // o atributo `number` não voltou na recuperação em partes
      const items = ALL_ATTRIBUTES.filter(({ code }) => code !== "number");
      const fromTitle = PaniniImporterService.toRecord(
        { ...product(null), name: "Absolute Superman 04" },
        { items, complete: false },
      );
      const fromTotal = record("A Saga Do Batman Vol. 3/59");

      expect(fromTitle).toMatchObject({
        title: "Absolute Superman",
        publisherCollection: { name: "Absolute Superman", number: "4" },
        missingFields: [],
      });
      expect(fromTotal.publisherCollection?.number).toBe("59");
    });

    it.each([
      // edição única: a Panini põe nº 1, que não quer dizer nada
      ["Batman: Lenda Imortal", "1"],
      ["Batman: Ano Um (DC De Bolso)", "14"],
      // o número do título não é o da Panini: faz parte do nome
      ["Superman 1978", "1"],
    ])("%s: sem numeração no título, é edição única, sem número, e o título é também o nome da coleção", (name, number) => {
      const result = record(name, number);

      expect(result).toMatchObject({
        title: name,
        publisherCollection: { code: "ABCDE", name },
        missingFields: [],
      });
      expect(result.publisherCollection?.number).toBeUndefined();
    });

    it("sem Publisher Collection, o título fica com a numeração", () => {
      const record = PaniniImporterService.toRecord({
        ...product([]),
        name: "Absolute Batman 03",
      });

      expect(record.title).toBe("Absolute Batman 03");
      expect(record.publisherCollection).toBeUndefined();
    });

    it("a variante perde o sufixo de capa variante e a numeração", () => {
      const variant = PaniniImporterService.toRecord({
        ...product([
          { code: "collection_code", value: "ABATM" },
          { code: "number", value: "7" },
        ]),
        sku: "ABATM007V2",
        name: "Absolute Batman 07 - Capa Variante 2",
      });

      expect(variant).toMatchObject({
        title: "Absolute Batman",
        publisherCollection: { name: "Absolute Batman", number: "7" },
      });
    });
  });

  it.each([
    ["ABATM007", "ABATM007", "regular"],
    ["ABATM007V", "ABATM007", "variant"],
    ["ABATM007V2", "ABATM007", "variant"],
    ["ABATM001R", "ABATM001", "reprint"],
    ["ADCPO003R2", "ADCPO003", "reprint"],
    // boxes, kits e coleções completas são produtos próprios
    ["AMADR001B", "AMADR001B", "regular"],
    ["ACBLL001BOX", "ACBLL001BOX", "regular"],
    ["AMNHA001C", "AMNHA001C", "regular"],
  ])("lê o SKU %s como o código-base %s, do tipo %s", (sku, code, kind) => {
    const record = PaniniImporterService.toRecord({ ...product([]), sku });
    expect(record).toMatchObject({ sku, code, kind });
  });

  it("não inventa o endereço do produto sem url_key: o registro cai na validação", () => {
    const record = PaniniImporterService.toRecord({
      ...product([]),
      url_key: " ",
    });
    expect(ImportRecordSchema.safeParse(record).success).toBe(false);
  });

  it("tira o sufixo de capa variante do título da variante", () => {
    const variant = PaniniImporterService.toRecord({
      ...product([]),
      sku: "ABATM007V2",
      name: "Absolute Batman 07 - Capa Variante 2",
    });
    const regular = PaniniImporterService.toRecord({
      ...product([]),
      sku: "ABATM007",
      name: "Absolute Batman 07 - Capa Variante 2",
    });
    expect(variant.title).toBe("Absolute Batman 07");
    expect(regular.title).toBe("Absolute Batman 07 - Capa Variante 2");
  });

  it("aceita a data com horário, como o Magento às vezes entrega", () => {
    const record = PaniniImporterService.toRecord(
      product([{ code: "release_date", value: "2027-01-21 00:00:00" }]),
    );
    expect(record.releaseDate).toBe("2027-01-21");
    expect(record.missingFields).toEqual([]);
  });
});

/** Um produto da busca com a coleção da editora dada. */
function searchHit(sku: string, sourceCollection: string, type = "simple") {
  return {
    ...product([
      { code: "collection", value: sourceCollection },
      { code: "erp_product_type", value: type },
    ]),
    sku,
  };
}

/** Um produto da busca que veio sem os atributos. */
function searchHitWithoutAttributes(sku: string) {
  return { ...product(null), sku };
}

describe("PaniniImporterService.sourceCollectionQueries", () => {
  it("tenta o nome inteiro e depois tira palavras do fim, onde ficam ano, número e volume", () => {
    expect(
      PaniniImporterService.sourceCollectionQueries(
        "LANTERNA VERDE (2025) N.01",
      ),
    ).toEqual([
      "LANTERNA VERDE (2025) N.01",
      "LANTERNA VERDE (2025)",
      "LANTERNA VERDE",
      "LANTERNA",
    ]);
  });

  it("ignora espaços repetidos e nas pontas", () => {
    expect(
      PaniniImporterService.sourceCollectionQueries("  A SAGA DO   FLASH "),
    ).toEqual(["A SAGA DO FLASH", "A SAGA DO", "A SAGA", "A"]);
  });
});

describe("PaniniImporterService.sourceCollectionCode", () => {
  it("usa os 5 primeiros caracteres do SKU do primeiro produto daquela coleção", () => {
    expect(
      PaniniImporterService.sourceCollectionCode("A SAGA DO BATMAN", [
        searchHit("SUB1234", "A SAGA DO BATMAN", "subscription"),
        searchHitWithoutAttributes("ABCDE010"),
        searchHit("XYZWV001", "A SAGA DO SUPERMAN"),
        searchHit("ASABA071", "A SAGA DO BATMAN"),
        searchHit("ASABA070", "A SAGA DO BATMAN"),
      ]),
    ).toBe("ASABA");
  });

  it("compara o texto sem caixa, acentos nem espaços repetidos", () => {
    expect(
      PaniniImporterService.sourceCollectionCode(
        "  lanterna verde (2025)  n.01",
        [searchHit("ALVER001", "LANTERNA VERDE (2025) N.01")],
      ),
    ).toBe("ALVER");
    expect(
      PaniniImporterService.sourceCollectionCode("CACADOR DE MARTE", [
        searchHit("ACMAR002", "Caçador de Marte"),
      ]),
    ).toBe("ACMAR");
  });

  it("não acha código quando nenhum produto é daquela coleção", () => {
    expect(
      PaniniImporterService.sourceCollectionCode("A SAGA DO BATMAN", [
        searchHit("ABCDE001", "A SAGA DO BATMAN ESPECIAL"),
        searchHit("SUB1234", "A SAGA DO BATMAN", "subscription"),
      ]),
    ).toBeUndefined();
  });
});

describe("PaniniImporterService.isPublication", () => {
  it.each([
    [
      "um produto comum",
      product([{ code: "erp_product_type", value: "simple" }]),
      true,
    ],
    [
      "um produto em pré-venda",
      product([{ code: "erp_product_type", value: "pre_sale" }]),
      true,
    ],
    ["um produto sem atributos", product(null), true],
    [
      "uma assinatura",
      {
        ...product([{ code: "erp_product_type", value: "subscription" }]),
        sku: "SUB1234",
      },
      false,
    ],
    [
      "uma assinatura sem atributos, pelo SKU",
      { ...product(null), sku: "SUB1234" },
      false,
    ],
    [
      "uma coleção cujo código começa com SUB",
      { ...product(null), sku: "SUBMA001" },
      true,
    ],
  ])("%s → %s", (_, item, expected) => {
    expect(PaniniImporterService.isPublication(item)).toBe(expected);
  });
});

/**
 * Um atributo na Panini falsa: as flags dizem em quais partes de
 * `custom_attributesV2` ele cai (a que falta conta como `false`), e um
 * atributo `broken` derruba toda parte que o inclui, como na Panini.
 */
type FakeAttribute = Attribute & {
  flags: Record<string, boolean>;
  broken?: boolean;
};

/** Flags de cada grupo de atributos, como nas partes da Panini. */
const LISTED = { used_in_product_listing: true, is_searchable: true };
const LISTED_HTML = {
  used_in_product_listing: true,
  is_html_allowed_on_front: true,
};
const ON_FRONT = { is_visible_on_front: true };
const HIDDEN = {};

/**
 * A API GraphQL da Panini, de mentira, com um só produto: responde ao
 * `route`, à listagem e às consultas de atributos em partes (cada alias
 * `custom_attributesV2(filters: {…})`), aplicando as flags e os atributos
 * quebrados.
 */
class FakePanini {
  /** As páginas de produto pedidas, na ordem. */
  readonly pagesFetched: string[] = [];

  constructor(
    private readonly attributes: FakeAttribute[],
    private readonly page: string | Error = "",
  ) {}

  readonly product = {
    sku: "ABCDE006",
    name: "Herói Exemplo 06",
    url_key: "heroi-exemplo-06",
  };

  readonly url = new URL("https://panini.com.br/heroi-exemplo-06");

  readonly client = {
    query: async <T>(
      query: string,
      variables: Record<string, unknown>,
      schema: z.ZodType<T>,
    ) => {
      const { data, errors } = this.answer(query, variables);
      return { data: schema.parse(data), errors };
    },
  };

  readonly pages = {
    fetch: async (url: string) => {
      this.pagesFetched.push(url);
      if (this.page instanceof Error) throw this.page;
      return this.page;
    },
  };

  private answer(query: string, variables: Record<string, unknown>) {
    if (query.includes("route(")) {
      return {
        data: {
          route: {
            type: "PRODUCT",
            relative_url: variables.url,
            redirect_code: 0,
            sku: this.product.sku,
          },
        },
        errors: [],
      };
    }
    const parts = [
      ...query.matchAll(
        /(\w+): custom_attributesV2\(filters: \{ ([^}]*) \}\)/g,
      ),
    ];
    if (parts.length === 0) {
      // a listagem: os atributos inteiros, que falham se algum está quebrado
      const items = this.select({});
      return {
        data: {
          products: {
            items: [
              { ...this.product, custom_attributesV2: items && { items } },
            ],
          },
        },
        errors: items ? [] : [this.error("custom_attributesV2")],
      };
    }
    const item: Record<string, unknown> = { sku: this.product.sku };
    const errors = [];
    for (const [, alias = "", filters = ""] of parts) {
      const items = this.select(FakePanini.parseFilters(filters));
      item[alias] = items && { items };
      if (!items) errors.push(this.error(alias));
    }
    return { data: { products: { items: [item] } }, errors };
  }

  /** Os atributos que casam com as flags; `null` se algum deles está quebrado. */
  private select(filters: Record<string, boolean>) {
    const matching = this.attributes.filter((attribute) =>
      Object.entries(filters).every(
        ([flag, value]) => (attribute.flags[flag] ?? false) === value,
      ),
    );
    if (matching.some((attribute) => attribute.broken)) return null;
    return matching.map(({ code, value, selected_options }) => ({
      code,
      value,
      selected_options,
    }));
  }

  private error(field: string) {
    return {
      message: "Internal server error",
      path: ["products", "items", 0, field],
    };
  }

  private static parseFilters(text: string): Record<string, boolean> {
    return Object.fromEntries(
      text.split(", ").map((pair) => {
        const [flag = "", value] = pair.split(": ");
        return [flag, value === "true"];
      }),
    );
  }
}

/** Os atributos de um produto completo, cada um no grupo de flags em que a Panini o põe. */
const FAKE_ATTRIBUTES: FakeAttribute[] = [
  { code: "collection_code", value: "ABCDE", flags: LISTED },
  {
    code: "binding_description",
    selected_options: [{ label: "Canoa" }],
    flags: LISTED,
  },
  {
    code: "editorial",
    selected_options: [{ label: "DC Comics" }],
    flags: LISTED,
  },
  { code: "isbn", value: "9780000000006", flags: LISTED },
  { code: "pages", value: "48", flags: LISTED },
  { code: "number", value: "6", flags: LISTED },
  { code: "is_pre_sale", value: "0", flags: LISTED },
  { code: "erp_product_type", value: "simple", flags: LISTED },
  { code: "release_date", value: "2026-07-10 00:00:00", flags: LISTED_HTML },
  {
    code: "author",
    selected_options: [{ label: "Fulana de Tal" }, { label: "Beltrano" }],
    flags: ON_FRONT,
  },
  {
    code: "product_contains",
    value: "<p>Exemplo (2024) 11-12</p>",
    flags: ON_FRONT,
  },
  {
    code: "cloudimage_base_image_full",
    value: "https://cdn.example.test/capa-S897-f.webp",
    flags: HIDDEN,
  },
];

/** Um atributo quebrado com as flags dadas, mais as extras que o separam (ou não) dos vizinhos. */
const broken = (flags: Record<string, boolean>): FakeAttribute => ({
  code: "atributo_quebrado",
  value: "?",
  flags,
  broken: true,
});

/**
 * Uma página de produto mínima, escrita à mão com a estrutura da loja: a
 * tabela de detalhes (rótulos com entidades HTML, como lá) e os blocos
 * JSON-LD: o de outro tipo, com outra imagem, e o do produto, que traz a
 * capa grande e a sinopse.
 */
const PRODUCT_PAGE = `<!doctype html>
<html><head>
<meta property="og:image" content="https://cdn.example.test/capa-S265-FWEBP" />
<script type="application/ld+json">{"@type": "Organization", "image": ["https://cdn.example.test/logo.png"]}</script>
<script type="application/ld+json">{
    "@type": "Product",
    "name": "Herói Exemplo 06",
    "description": "sinopse que não entra",
    "image": [
        "https://cdn.example.test/capa-S897-f.webp"
    ]
}</script>
</head><body>
<table class="data table additional-attributes" id="product-attribute-specs-table"><tbody>
<tr><td class="col data" data-th="Refer&#xEA;ncia">ABCDE006</td></tr>
<tr><td class="col data" data-th="Autores">Fulana de Tal, Beltrano</td></tr>
<tr><td class="col data" data-th="Conte&#xFA;do&#x20;original"><p><span style="color:rgb(0,0,0);"><i>Exemplo (2024) 11-12</i></span></p></td></tr>
</tbody></table>
</body></html>`;

describe("PaniniImporterService: atributos que a Panini não entrega", () => {
  let mongo: Awaited<ReturnType<typeof startTestMongo>>;
  let db: Db;
  let repos: Repositories;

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
  });

  /** O registro que o plano da importação traz para o produto da Panini falsa. */
  async function planned(panini: FakePanini) {
    const importer = new PaniniImporterService(
      {
        ...repos,
        follows: NO_FOLLOWS,
        now: () => new Date("2026-12-24T12:00:00Z"),
      },
      panini.client,
      panini.pages,
    );
    const plan = await importer.plan(panini.url);
    expect(plan.failures).toEqual([]);
    const [publication] = plan.toImport;
    if (!publication) throw new Error("nothing planned");
    return publication;
  }

  it("subdivide uma parte que falhou e usa os atributos das subpartes que voltam", async () => {
    // quebrado no grupo da data, mas separável dela por outra flag
    const panini = new FakePanini([
      ...FAKE_ATTRIBUTES,
      broken({ ...LISTED_HTML, is_filterable: true }),
    ]);

    const { record } = await planned(panini);

    expect(record.releaseDate).toBe("2026-07-10");
    expect(record.authors).toEqual(["Fulana de Tal", "Beltrano"]);
    expect(record.missingFields).toEqual([]);
  });

  it("lê da página do produto os autores, o conteúdo original e a capa que nenhuma subparte devolve", async () => {
    // quebrados com as mesmas flags dos autores e da capa: nada os separa
    const panini = new FakePanini(
      [...FAKE_ATTRIBUTES, broken(ON_FRONT), broken(HIDDEN)],
      PRODUCT_PAGE,
    );

    const publication = await planned(panini);

    expect(panini.pagesFetched).toEqual([panini.url.href]);
    expect(publication.record).toMatchObject({
      authors: ["Fulana de Tal", "Beltrano"],
      coverUrl: "https://cdn.example.test/capa-S897-f.webp",
      releaseDate: "2026-07-10",
      missingFields: [],
    });
    expect(publication.originalContent.text).toBe("Exemplo (2024) 11-12");
    expect(publication.contents.map((issue) => issue.number)).toEqual([
      "11",
      "12",
    ]);
    expect(publication.pending).toBe(false);
  });

  it.each([
    [
      "mudou de layout",
      "<html><body><dl><dt>Autores</dt><dd>Fulana</dd></dl></body></html>",
    ],
    ["falha", new Error("HTTP 503")],
  ])("se a página do produto %s, os campos seguem faltando e o produto é importado", async (_, page) => {
    const panini = new FakePanini(
      [...FAKE_ATTRIBUTES, broken(ON_FRONT), broken(HIDDEN)],
      page,
    );

    const { record } = await planned(panini);

    expect(panini.pagesFetched).toHaveLength(1);
    expect(record.authors).toEqual([]);
    expect(record.coverUrl).toBeUndefined();
    expect(record.originalContentHtml).toBeUndefined();
    expect(record.missingFields).toEqual([
      "authors",
      "coverUrl",
      "originalContent",
    ]);
  });

  it("não lê a página quando a API entrega tudo, nem quando o que falta não está nela", async () => {
    const complete = new FakePanini(FAKE_ATTRIBUTES, PRODUCT_PAGE);
    // só a data e o ISBN faltam: nenhum dos dois vem da página
    const withoutDate = new FakePanini(
      [
        ...FAKE_ATTRIBUTES.map((attribute) => {
          if (attribute.code !== "isbn") return attribute;
          return { ...attribute, flags: LISTED_HTML };
        }),
        broken(LISTED_HTML),
      ],
      PRODUCT_PAGE,
    );

    const completeRecord = (await planned(complete)).record;
    const withoutDateRecord = (await planned(withoutDate)).record;

    expect(complete.pagesFetched).toEqual([]);
    expect(completeRecord.missingFields).toEqual([]);
    expect(withoutDate.pagesFetched).toEqual([]);
    expect(withoutDateRecord.missingFields).toEqual(["isbn", "releaseDate"]);
  });
});
