import { describe, expect, it } from "vitest";
import { BadRequestError } from "@/server/errors";
import { PaniniImporterService } from "@/server/services/importer/panini-importer-service";

const parse = (url: string) => PaniniImporterService.parseUrl(new URL(url));

describe("PaniniImporterService.parseUrl", () => {
  it("lê a URL de um produto como o caminho a resolver na Panini", () => {
    expect(parse("https://panini.com.br/absolute-batman-01")).toEqual({
      kind: "path",
      path: "absolute-batman-01",
    });
  });

  it.each([
    "https://panini.com.br/absolute-batman-01/",
    "https://www.panini.com.br/absolute-batman-01?utm_source=instagram&utm_medium=social",
    "https://panini.com.br/absolute-batman-01/?gclid=abc&fbclid=def",
  ])("ignora a barra final e os parâmetros de rastreio em %s", (url) => {
    expect(parse(url)).toEqual({ kind: "path", path: "absolute-batman-01" });
  });

  it("mantém o caminho de categoria antes do produto, para a Panini resolver", () => {
    expect(
      parse("https://panini.com.br/dc-comics/outros/absolute-batman-01"),
    ).toEqual({ kind: "path", path: "dc-comics/outros/absolute-batman-01" });
  });

  it.each([
    ["um filtro de listagem", "https://panini.com.br/dc-comics?year=2025"],
    ["a busca", "https://panini.com.br/catalogsearch/result/?q=batman"],
    ["a página inicial", "https://panini.com.br/"],
  ])("recusa %s até a fatia de listagens", (_, url) => {
    expect(() => parse(url)).toThrow(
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
      urlKey: "heroi-exemplo-vol-01",
      title: "Herói Exemplo Vol. 01",
      isbn: "9780000000001",
      sourceCollection: { code: "ABCDE", name: "HEROI EXEMPLO" },
      sourceCollectionNumber: "1",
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
      urlKey: "heroi-exemplo-vol-01",
      title: "Herói Exemplo Vol. 01",
      authors: [],
      isPreSale: false,
      price: { cents: 3990, currency: "BRL" },
      missingFields: [
        "isbn",
        "collection",
        "collectionNumber",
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

  it("aceita a data com horário, como o Magento às vezes entrega", () => {
    const record = PaniniImporterService.toRecord(
      product([{ code: "release_date", value: "2027-01-21 00:00:00" }]),
    );
    expect(record.releaseDate).toBe("2027-01-21");
    expect(record.missingFields).toEqual([]);
  });
});
