import { setTimeout as sleep } from "node:timers/promises";
import { decodeHTML } from "entities";
import { HtmlUtils } from "@/lib/html-utils";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import {
  BadRequestError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/server/errors";
import { createLogger } from "@/server/log";
import type {
  ImportRecordInput,
  ImportRecordKind,
} from "@/server/schemas/importer/import-record";
import {
  type PaniniAttribute,
  PaniniAttributePartsResponseSchema,
  type PaniniProduct,
  PaniniProductsResponseSchema,
  PaniniRouteResponseSchema,
} from "@/server/schemas/importer/panini";
import {
  type IgnoredFilter,
  type ImporterDeps,
  ImporterService,
} from "@/server/services/importer/importer-service";
import {
  type GraphqlError,
  PaniniGraphqlClient,
} from "@/server/services/importer/panini-graphql-client";
import { PaniniPageClient } from "@/server/services/importer/panini-page-client";

/** Os filtros de uma listagem da Panini, já lidos da URL. */
export type PaniniFilters = {
  /** Atributo filtrado → valores (rótulos, como o site os põe na URL). */
  attributes: Record<string, string[]>;
  /** Faixa de preço; sem uma das pontas, a faixa é aberta (`100-`). */
  price?: PriceRange;
};

type PriceRange = { from?: string; to?: string };

/**
 * O que a URL da Panini pede para importar. Só a API sabe se um caminho é
 * de produto ou de categoria; a busca já se sabe pela URL.
 */
export type PaniniTarget = (
  | { kind: "path"; path: string }
  | { kind: "search"; query: string }
) & {
  filters: PaniniFilters;
  /** Parâmetros que o importador não sabe aplicar e ignora. */
  ignored: IgnoredFilter[];
};

const log = createLogger("panini");

const HOSTS = new Set(["panini.com.br", "www.panini.com.br"]);
/** O endereço de um produto é este mais o `url_key`. */
const STORE_URL = "https://panini.com.br/";
const SEARCH_PATH = "catalogsearch/result";
/** Filtros do site que a API aceita como atributo, com o rótulo como valor. */
const FILTER_ATTRIBUTES = new Set([
  "year",
  "month",
  "binding_description",
  "editorial",
  "age_range_description",
  "publication_type_description",
  "collection",
]);
const PRICE_PARAM = "price";
/** O texto da busca, em `catalogsearch/result`. */
const SEARCH_PARAM = "q";
/** Parâmetros que não mudam o que a listagem tem: página, ordenação e tamanho da página. */
const IGNORED_PARAMS = new Set([
  "p",
  "product_list_order",
  "product_list_dir",
  "product_list_limit",
]);
/** Quantos redirecionamentos seguir antes de desistir. */
const MAX_REDIRECTS = 3;
/** Produtos por página numa listagem. */
const PAGE_SIZE = 50;
/** Pausa entre páginas, por cortesia com a Panini. */
const PAGE_DELAY_MS = 500;
/**
 * Trava contra uma listagem que nunca acaba (a API passou a repetir a
 * última página, por exemplo): 200 páginas são 10 mil produtos, mais que
 * o catálogo inteiro da Panini.
 */
const MAX_PAGES = 200;

/**
 * Campos da Publication que só vêm em `custom_attributesV2`, com os
 * atributos da Panini de onde cada um sai. Quando a Panini não entrega os
 * atributos, todos eles faltam; quando entrega só parte, falta o campo de
 * que algum atributo não voltou.
 */
const FIELD_ATTRIBUTES = {
  isbn: ["isbn"],
  publisherCollection: ["collection_code"],
  pages: ["pages"],
  binding: ["binding_description"],
  releaseDate: ["release_date"],
  authors: ["author"],
  editorial: ["editorial"],
  isPreSale: ["is_pre_sale", "erp_product_type"],
  coverUrl: ["cloudimage_base_image_full"],
  originalContent: ["product_contains"],
} as const satisfies Record<string, readonly string[]>;

/**
 * Os campos que a página do produto também mostra, com o rótulo de cada um
 * na tabela de detalhes (a capa vem do JSON-LD). São lidos dela só quando
 * a API não os entregou (ver `fillFromPage`).
 */
const PAGE_LABELS = {
  authors: "Autores",
  originalContent: "Conteúdo original",
} as const;
const PAGE_FIELDS = ["authors", "originalContent", "coverUrl"] as const;

/** O que a página do produto trouxe dos `PAGE_FIELDS`. */
type ProductPage = {
  authors?: string[];
  originalContentHtml?: string;
  coverUrl?: string;
};

/** Atributos recuperados em partes, quando `custom_attributesV2` falhou. */
export type RecoveredAttributes = {
  items: PaniniAttribute[];
  /** Se todas as partes voltaram; senão, o que não veio pode ter se perdido. */
  complete: boolean;
};
/** Rótulo que a Panini usa quando não sabe a encadernação. */
const UNKNOWN_BINDING = "Não disponível";
/** `erp_product_type` de uma assinatura, que não é Publication. */
const SUBSCRIPTION_TYPE = "subscription";
/**
 * As formas de numeração no título da Panini, da mais específica à mais
 * genérica: vale a primeira que casar (ver `splitNumbering`).
 */
const TITLE_NUMBERINGS = [
  RegexUtils.PANINI_TITLE_NUMBER_OF_TOTAL,
  RegexUtils.PANINI_TITLE_VOLUME,
  RegexUtils.PANINI_TITLE_TRAILING_NUMBER,
];
/** O código da coleção da editora são os primeiros caracteres do SKU. */
const COLLECTION_CODE_LENGTH = 5;

const ROUTE_QUERY = `query ($url: String!) {
  route(url: $url) {
    type
    relative_url
    redirect_code
    ... on ProductInterface { sku }
    ... on CategoryInterface { id }
  }
}`;

/** Os atributos de `custom_attributesV2`: valor simples ou opções escolhidas. */
const ATTRIBUTE_ITEMS = `items {
  code
  ... on AttributeValue { value }
  ... on AttributeSelectedOptions { selected_options { label } }
}`;

/**
 * Uma página de produtos: pelo SKU, por categoria ou por busca, com os
 * filtros da URL. Sem `description` nem `short_description`: a sinopse
 * nunca é pedida.
 */
const PRODUCTS_QUERY = `query ($search: String, $filter: ProductAttributeFilterInput, $page: Int!) {
  products(search: $search, filter: $filter, pageSize: ${PAGE_SIZE}, currentPage: $page) {
    items {
      sku
      name
      url_key
      price_range { minimum_price { regular_price { value currency } } }
      custom_attributesV2 { ${ATTRIBUTE_ITEMS} }
    }
  }
}`;

/**
 * As flags do `AttributeFilterInput` da Panini, na ordem em que dividem
 * uma parte que falhou (ver `splitFailedParts`): primeiro as que não
 * definem as partes iniciais.
 */
const ATTRIBUTE_FLAGS = [
  "is_filterable",
  "is_wysiwyg_enabled",
  "is_visible_in_advanced_search",
  "is_used_for_price_rules",
  "is_filterable_in_search",
  "is_comparable",
  "is_html_allowed_on_front",
  "is_used_for_promo_rules",
  "used_in_product_listing",
  "is_searchable",
  "is_visible_on_front",
] as const;

/** Um filtro de `custom_attributesV2`: as flags que o atributo precisa ter. */
type AttributeFilter = Partial<
  Record<(typeof ATTRIBUTE_FLAGS)[number], boolean>
>;

/**
 * Os atributos de um produto divididos em partes pelas flags do
 * `AttributeFilterInput`. A Panini falha ao montar `custom_attributesV2`
 * de cerca de 11% dos produtos por causa de um ou outro atributo; pedido
 * em partes, só a parte com o atributo problemático falha e as outras
 * voltam. As partes cobrem todos os atributos, menos a que tem a sinopse
 * (`description`), que nunca é pedida.
 */
const ATTRIBUTE_PARTS: AttributeFilter[] = [
  { used_in_product_listing: true, is_searchable: true },
  {
    used_in_product_listing: true,
    is_searchable: false,
    is_visible_on_front: true,
  },
  {
    used_in_product_listing: true,
    is_searchable: false,
    is_visible_on_front: false,
    is_html_allowed_on_front: true,
  },
  {
    used_in_product_listing: true,
    is_searchable: false,
    is_visible_on_front: false,
    is_html_allowed_on_front: false,
    is_comparable: true,
  },
  {
    used_in_product_listing: true,
    is_searchable: false,
    is_visible_on_front: false,
    is_html_allowed_on_front: false,
    is_comparable: false,
    is_used_for_promo_rules: true,
  },
  {
    used_in_product_listing: true,
    is_searchable: false,
    is_visible_on_front: false,
    is_html_allowed_on_front: false,
    is_comparable: false,
    is_used_for_promo_rules: false,
  },
  { used_in_product_listing: false, is_visible_on_front: true },
  {
    used_in_product_listing: false,
    is_visible_on_front: false,
    is_searchable: true,
    is_used_for_promo_rules: true,
  },
  {
    used_in_product_listing: false,
    is_visible_on_front: false,
    is_searchable: false,
  },
];
/** Prefixo do alias de cada parte na consulta: `part0`, `part1`… */
const PART_ALIAS = "part";
/** A Panini recusa mais de 10 aliases por consulta. */
const MAX_PARTS_PER_QUERY = 10;
/**
 * Teto de consultas para subdividir as partes que falharam de um produto:
 * com o atributo quebrado em vários grupos, a divisão poderia seguir por
 * muitas rodadas.
 */
const MAX_SPLIT_QUERIES = 20;

/** Filtro de um atributo na API: um valor vira `eq`, vários viram `in`, e o preço vira `{ from, to }`. */
type GraphqlFilter =
  | { eq: string }
  | { in: string[] }
  | { match: string }
  | PriceRange;

/** As variáveis de uma consulta de listagem: busca ou categoria, mais os filtros. */
type ListingVariables = {
  search?: string;
  filter: Record<string, GraphqlFilter>;
};

/** Os atributos de um produto, lidos de `custom_attributesV2`. */
type ProductAttributes = {
  /** O valor simples do atributo; vazio conta como ausente. */
  value(code: string): string | undefined;
  /** Os rótulos das opções escolhidas. */
  labels(code: string): string[];
};

/** O que um caminho da loja é, segundo o `route(url:)`. */
type ResolvedRoute =
  | { type: "PRODUCT"; sku: string }
  | { type: "CATEGORY"; id: number };

/** Quem responde às consultas GraphQL: a Panini, ou uma falsa nos testes. */
type GraphqlClient = Pick<PaniniGraphqlClient, "query">;

/** Quem busca o HTML das páginas de produto: a loja, ou uma falsa nos testes. */
type PageClient = Pick<PaniniPageClient, "fetch">;

/** As partes de atributos de um produto, como a consulta em partes as devolve. */
type AttributeParts = Record<string, { items: PaniniAttribute[] } | null>;

export class PaniniImporterService extends ImporterService {
  readonly source = "panini";

  constructor(
    deps: ImporterDeps,
    private readonly client: GraphqlClient = new PaniniGraphqlClient(),
    private readonly pages: PageClient = new PaniniPageClient(),
  ) {
    super(deps);
  }

  /**
   * Lê a URL de uma página da Panini: um caminho (produto ou categoria, só
   * a API sabe qual) ou a busca, com os filtros do site. A página, a
   * ordenação e o rastreio são ignorados em silêncio; qualquer outro
   * parâmetro também, mas vai para `ignored`, para quem importa saber que a
   * listagem pode ter mais do que o site mostra.
   */
  static parseUrl(url: URL): PaniniTarget {
    const path = PaniniImporterService.trimSlashes(url.pathname);
    if (path === "") throw PaniniImporterService.urlUnsupported(url, { path });
    const isSearch = path === SEARCH_PATH;
    let query = "";
    const filters: PaniniFilters = { attributes: {} };
    const ignored: IgnoredFilter[] = [];
    for (const [param, rawValue] of url.searchParams) {
      const arrayName = param.match(RegexUtils.ARRAY_PARAM)?.[1];
      const name = arrayName ?? param;
      const value = rawValue.trim();
      if (PaniniImporterService.isIgnoredParam(name)) continue;
      if (isSearch && name === SEARCH_PARAM) {
        query = value;
        continue;
      }
      if (FILTER_ATTRIBUTES.has(name)) {
        if (value === "") continue;
        // `attr[0]=…&attr[1]=…` soma valores; um `attr=…` repetido fica com o último, como no site
        filters.attributes[name] = arrayName
          ? [...(filters.attributes[name] ?? []), value]
          : [value];
        continue;
      }
      const price =
        name === PRICE_PARAM ? PaniniImporterService.parsePrice(value) : null;
      if (price) filters.price = price;
      else ignored.push({ param: name, value });
    }
    if (!isSearch) return { kind: "path", path, filters, ignored };
    if (query === "") throw PaniniImporterService.urlUnsupported(url, { path });
    return { kind: "search", query, filters, ignored };
  }

  /** `20-50`, `100-` ou `-50`; `null` se não é uma faixa. */
  private static parsePrice(value: string): PriceRange | null {
    const [, from, to] = value.match(RegexUtils.PRICE_RANGE) ?? [];
    if (!from && !to) return null;
    return { ...(from && { from }), ...(to && { to }) };
  }

  private static isIgnoredParam(name: string): boolean {
    return IGNORED_PARAMS.has(name) || RegexUtils.TRACKING_PARAM.test(name);
  }

  /**
   * Converte um produto da Panini no registro de importação. A sinopse fica
   * de fora. Um atributo que veio num formato ilegível vai para
   * `missingFields`, em vez de derrubar o registro. Quando a Panini não
   * entregou `custom_attributesV2`, usa os atributos `recovered` em partes,
   * se houver. Se alguma parte falhou, falta o campo de que algum atributo
   * não voltou; se todas voltaram, falta só o ilegível, como no caminho
   * normal (um produto sem ISBN não tem o que faltar).
   */
  static toRecord(
    product: PaniniProduct,
    recovered?: RecoveredAttributes,
  ): ImportRecordInput {
    const items = product.custom_attributesV2?.items ?? recovered?.items ?? [];
    const attributes = PaniniImporterService.readAttributes(items);
    const unreadable: string[] = [];

    const rawPages = attributes.value("pages");
    const pages = PaniniImporterService.readPages(rawPages);
    if (rawPages !== undefined && pages === undefined) {
      unreadable.push("pages");
    }

    const rawDate = attributes.value("release_date");
    const releaseDate = rawDate?.match(RegexUtils.DATE_PREFIX)?.[1];
    if (rawDate !== undefined && releaseDate === undefined) {
      unreadable.push("releaseDate");
    }

    const { code, kind } = PaniniImporterService.readSku(product.sku);
    const url = PaniniImporterService.productUrl(product.url_key);
    const { title, publisherCollection } =
      PaniniImporterService.readPublisherCollection(
        PaniniImporterService.readTitle(product.name, kind),
        attributes,
      );
    const binding = PaniniImporterService.readBinding(attributes);
    const isPreSale =
      attributes.value("is_pre_sale") === "1" ||
      attributes.value("erp_product_type") === "pre_sale";
    const price = PaniniImporterService.readPrice(product);

    // sem os atributos (ou sem todas as partes), falta o que eles trariam
    const missingFields = [...unreadable];
    if (!product.custom_attributesV2 && !recovered?.complete) {
      missingFields.unshift(...PaniniImporterService.fieldsWithout(items));
    }

    return {
      sku: product.sku,
      code,
      kind,
      url,
      title,
      isbn: attributes.value("isbn"),
      publisherCollection,
      pages,
      binding,
      releaseDate,
      authors: attributes.labels("author"),
      editorial: attributes.labels("editorial")[0],
      isPreSale,
      coverUrl: attributes.value("cloudimage_base_image_full"),
      price,
      originalContentHtml: attributes.value("product_contains"),
      missingFields,
    };
  }

  /** O número de páginas, se for um inteiro positivo. */
  private static readPages(raw: string | undefined): number | undefined {
    if (raw === undefined) return;
    const pages = Number(raw);
    if (!Number.isInteger(pages) || pages <= 0) return;
    return pages;
  }

  /**
   * O endereço do produto na loja. Sem `url_key`, fica vazio, e o registro
   * cai na validação em vez de apontar para a página inicial da loja.
   */
  private static productUrl(urlKey: string): string {
    const key = urlKey.trim();
    if (!key) return "";
    return `${STORE_URL}${key}`;
  }

  /** Na variante, o título sem ` - Capa Variante…`: a Publication que só tem a variante já nasce com o título certo. */
  private static readTitle(name: string, kind: ImportRecordKind): string {
    if (kind !== "variant") return name;
    return name.replace(RegexUtils.PANINI_VARIANT_TITLE_SUFFIX, "");
  }

  /**
   * O título e a Publisher Collection, quando o produto tem o código dela.
   * O nome da coleção é o título sem a numeração ("Absolute Batman 03" →
   * "Absolute Batman"), e não o atributo `collection`, que traz nomes
   * internos da Panini ("ABSOLUTE FLASH N.01"). O número é o do título,
   * e o título perde a numeração, que o número já mostra. Sem numeração no
   * título, ou se o número do título não é o do atributo `number` (então
   * faz parte do nome), é edição única: sem número, mesmo que a Panini
   * ponha um ("nº 1"), e com o título inteiro, que é também o nome da
   * coleção. Por isso o número nunca falta: ou está no título, ou não há.
   */
  private static readPublisherCollection(
    fullTitle: string,
    attributes: ProductAttributes,
  ): Pick<ImportRecordInput, "title" | "publisherCollection"> {
    const code = attributes.value("collection_code");
    if (!code) return { title: fullTitle };
    const given = attributes.value("number");
    const numbering = PaniniImporterService.splitNumbering(fullTitle);
    const matches =
      numbering !== undefined &&
      (given === undefined || Number(given) === numbering.number);
    if (!matches) {
      return {
        title: fullTitle,
        publisherCollection: { code, name: fullTitle },
      };
    }
    return {
      title: numbering.title,
      publisherCollection: {
        code,
        name: numbering.name,
        number: String(numbering.number),
      },
    };
  }

  /**
   * A numeração do título, pela primeira forma de `TITLE_NUMBERINGS` que
   * casar: o nome antes dela, o número e o título sem ela.
   */
  private static splitNumbering(
    title: string,
  ): { name: string; number: number; title: string } | undefined {
    for (const pattern of TITLE_NUMBERINGS) {
      const groups = title.match(pattern)?.groups;
      if (!groups) continue;
      // o número no fim não tem `rest`
      const { name = "", number = "", rest = "" } = groups;
      return {
        name: name.trim(),
        number: Number(number),
        title: `${name}${rest}`.trim(),
      };
    }
  }

  /** A encadernação; o rótulo "Não disponível" conta como ausente. */
  private static readBinding(
    attributes: ProductAttributes,
  ): string | undefined {
    const binding = attributes.labels("binding_description")[0];
    if (binding === UNKNOWN_BINDING) return;
    return binding;
  }

  /** O preço em centavos. */
  private static readPrice(product: PaniniProduct): ImportRecordInput["price"] {
    const value = product.price_range?.minimum_price?.regular_price?.value;
    if (typeof value !== "number") return;
    return { cents: Math.round(value * 100), currency: "BRL" };
  }

  /**
   * O código-base e o tipo do produto pelo SKU: `V…` no fim é capa variante
   * e `R…` é reimpressão, ambos com o código sem o sufixo. Qualquer outro
   * sufixo (`B`, `BOX`, `C`…) é um box, kit ou coleção completa: um produto
   * próprio, com o código igual ao SKU.
   */
  private static readSku(sku: string): {
    code: string;
    kind: ImportRecordKind;
  } {
    const [, code, suffix] =
      sku.match(RegexUtils.PANINI_VARIANT_OR_REPRINT_SKU) ?? [];
    if (!code || !suffix) return { code: sku, kind: "regular" };
    return { code, kind: suffix.startsWith("V") ? "variant" : "reprint" };
  }

  /**
   * Se o produto é uma Publication. Assinaturas (ex.: "Assinatura Absolute
   * Batman - Bimestral") também são produtos da loja, mas não são uma
   * Publication: não reúnem Issues. A Panini as marca no
   * `erp_product_type`; sem os atributos, pelo SKU (`SUB` + número).
   */
  static isPublication(product: PaniniProduct): boolean {
    const type = PaniniImporterService.attributeValue(
      product,
      "erp_product_type",
    );
    return (
      type !== SUBSCRIPTION_TYPE &&
      !RegexUtils.PANINI_SUBSCRIPTION_SKU.test(product.sku)
    );
  }

  /**
   * As buscas para achar um produto da coleção da editora, em ordem: o nome
   * inteiro e depois com uma palavra a menos no fim de cada vez. A busca da
   * Panini não acha nada com o número ou o volume do rótulo (`N.01`,
   * `VOL. 1`), que ficam no fim: `LANTERNA VERDE (2025) N.01` só acha
   * produtos como `LANTERNA VERDE (2025)` ou `LANTERNA VERDE`.
   */
  static sourceCollectionQueries(name: string): string[] {
    const words = name.trim().split(RegexUtils.WHITESPACE_RUN);
    return words.map((_, i) => words.slice(0, words.length - i).join(" "));
  }

  /**
   * O código de uma coleção da editora a partir do nome que o site põe na
   * URL: a API não filtra pelo nome, só pelo código. Usa o primeiro
   * produto (que não seja assinatura) cuja coleção, normalizada, é igual
   * ao nome; o código são os 5 primeiros caracteres do SKU dele.
   */
  static sourceCollectionCode(
    name: string,
    products: PaniniProduct[],
  ): string | undefined {
    const wanted = TextUtils.toComparable(name);
    const match = products.find((product) => {
      const collection = PaniniImporterService.attributeValue(
        product,
        "collection",
      );
      return (
        PaniniImporterService.isPublication(product) &&
        collection !== undefined &&
        TextUtils.toComparable(collection) === wanted
      );
    });
    return match?.sku.slice(0, COLLECTION_CODE_LENGTH);
  }

  canHandle(url: URL): boolean {
    return HOSTS.has(url.hostname);
  }

  protected override ignoredFilters(url: URL): IgnoredFilter[] {
    return PaniniImporterService.parseUrl(url).ignored;
  }

  protected async fetchRecords(url: URL): Promise<unknown[]> {
    const target = PaniniImporterService.parseUrl(url);
    if (target.kind === "search") {
      return this.fetchListing(url, target.filters, { search: target.query });
    }

    const route = await this.resolveRoute(target.path, url);
    if (route.type === "CATEGORY") {
      return this.fetchListing(url, target.filters, {
        category_id: { eq: String(route.id) },
      });
    }
    // a página de um produto mostra o produto, com ou sem filtros na URL
    const products = (
      await this.fetchPage({ filter: { sku: { eq: route.sku } } }, 1)
    ).filter((product) => product.sku === route.sku);
    if (products.length === 0) throw PaniniImporterService.pageNotFound(url);
    return this.toRecords(products);
  }

  protected async fetchProducts(skus: string[]): Promise<unknown[]> {
    const products = (
      await this.fetchPage({ filter: { sku: { in: skus } } }, 1)
    ).filter((product) => skus.includes(product.sku));
    return this.toRecords(products);
  }

  /**
   * Uma listagem (busca ou categoria, mais os filtros da URL). O filtro de
   * coleção vira o código da coleção antes.
   */
  private async fetchListing(
    url: URL,
    filters: PaniniFilters,
    scope: { search: string } | { category_id: GraphqlFilter },
  ): Promise<unknown[]> {
    const { collection: sourceCollectionNames, ...attributes } =
      filters.attributes;
    const filter = PaniniImporterService.toGraphqlFilter({
      ...filters,
      attributes,
    });
    const variables: ListingVariables =
      "search" in scope
        ? { search: scope.search, filter }
        : { filter: { ...filter, ...scope } };
    if (!sourceCollectionNames) return this.fetchAllPages(url, variables);

    // A API só filtra a coleção da editora pelo código, e só por `match`
    // (aproximado, um código por vez): uma listagem por coleção, com os
    // SKUs daquele código.
    const records: unknown[] = [];
    for (const name of sourceCollectionNames) {
      await sleep(PAGE_DELAY_MS);
      const code = await this.resolveSourceCollectionCode(url, name);
      await sleep(PAGE_DELAY_MS);
      records.push(
        ...(await this.fetchAllPages(
          url,
          {
            ...variables,
            filter: { ...variables.filter, collection_code: { match: code } },
          },
          (product) => product.sku.startsWith(code),
        )),
      );
    }
    return records;
  }

  /**
   * O código da coleção da editora com aquele nome: busca o nome na API e
   * usa o primeiro produto da coleção (ver `sourceCollectionCode`).
   */
  private async resolveSourceCollectionCode(
    url: URL,
    name: string,
  ): Promise<string> {
    const queries = PaniniImporterService.sourceCollectionQueries(name);
    for (const [i, search] of queries.entries()) {
      if (i > 0) await sleep(PAGE_DELAY_MS);
      const products = await this.fetchPage({ search, filter: {} }, 1);
      const code = PaniniImporterService.sourceCollectionCode(name, products);
      if (code) return code;
    }
    throw new NotFoundError(
      "import_source_collection_not_found",
      `No Panini product in collection "${name}": ${url.href}`,
      { context: { url: url.href, collection: name } },
    );
  }

  /**
   * Todas as páginas de uma listagem, de 50 em 50, com uma pausa entre
   * elas, até a lista vir vazia: o `total_count` da Panini não bate com o
   * que ela entrega. Um SKU repetido entre páginas é tirado pela classe
   * base. `keep` descarta os produtos que a API trouxe a mais.
   */
  private async fetchAllPages(
    url: URL,
    variables: ListingVariables,
    keep: (product: PaniniProduct) => boolean = () => true,
  ): Promise<unknown[]> {
    const records: unknown[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      if (page > 1) await sleep(PAGE_DELAY_MS);
      const products = await this.fetchPage(variables, page);
      if (products.length === 0) return records;
      records.push(...(await this.toRecords(products.filter(keep))));
    }
    throw new ServiceUnavailableError(
      "import_source_unavailable",
      `Panini listing did not end after ${MAX_PAGES} pages: ${url.href}`,
      { context: { url: url.href, pages: MAX_PAGES } },
    );
  }

  private async fetchPage(
    variables: ListingVariables,
    page: number,
  ): Promise<PaniniProduct[]> {
    const { data, errors } = await this.client.query(
      PRODUCTS_QUERY,
      { ...variables, page },
      PaniniProductsResponseSchema,
    );
    // Erro só em `custom_attributesV2` é tolerado: os atributos são recuperados em partes.
    this.throwOnErrorsExcept(
      errors,
      (field) => field === "custom_attributesV2",
    );
    return data.products.items;
  }

  /**
   * Converte os produtos em registros. Os que vieram sem
   * `custom_attributesV2` são consultados de novo, com os atributos em
   * partes, e o que ainda faltar da página do produto vem dela; chegam com
   * o que der para recuperar.
   */
  private async toRecords(
    fetched: PaniniProduct[],
  ): Promise<ImportRecordInput[]> {
    // uma assinatura cujos atributos falharam e cujo SKU não é `SUB…` passa: não há como saber
    const products = fetched.filter((product) =>
      PaniniImporterService.isPublication(product),
    );
    const failed = products
      .filter((product) => !product.custom_attributesV2)
      .map((product) => product.sku);
    const recovered =
      failed.length > 0 ? await this.recoverAttributes(failed) : new Map();
    const records: ImportRecordInput[] = [];
    for (const product of products) {
      const record = PaniniImporterService.toRecord(
        product,
        recovered.get(product.sku),
      );
      records.push(await this.fillFromPage(record));
    }
    return records;
  }

  /**
   * Último recurso para os campos que a API não entregou: lê da página do
   * produto os `PAGE_FIELDS` que faltam, e o que vier sai de
   * `missingFields`. Sem nenhum deles faltando, a página não é pedida; se
   * ela falhar, o registro segue como estava.
   */
  private async fillFromPage(
    record: ImportRecordInput,
  ): Promise<ImportRecordInput> {
    const missing = record.missingFields ?? [];
    const wanted = PAGE_FIELDS.filter((field) => missing.includes(field));
    if (wanted.length === 0 || !record.url) return record;

    let html: string;
    try {
      await sleep(PAGE_DELAY_MS);
      html = await this.pages.fetch(record.url);
    } catch (error) {
      log.warn(`página de ${record.sku} não lida`, error);
      return record;
    }
    const page = PaniniImporterService.readProductPage(html);
    const values = {
      authors: page.authors,
      originalContent: page.originalContentHtml,
      coverUrl: page.coverUrl,
    };
    const recovered = new Set<string>(
      wanted.filter((field) => values[field] !== undefined),
    );
    const filled = { ...record };
    if (recovered.has("authors")) filled.authors = page.authors;
    if (recovered.has("originalContent")) {
      filled.originalContentHtml = page.originalContentHtml;
    }
    if (recovered.has("coverUrl")) filled.coverUrl = page.coverUrl;
    filled.missingFields = missing.filter((field) => !recovered.has(field));
    return filled;
  }

  /**
   * Os `PAGE_FIELDS` na página de um produto: os autores e o "Conteúdo
   * original" na tabela de detalhes, pelo rótulo, e a capa na primeira
   * imagem do JSON-LD do produto (`@type: Product`), a mesma URL que a API
   * dá. A sinopse não é lida. Um
   * campo que a página não tem, ou que mudou de lugar, fica de fora.
   */
  static readProductPage(html: string): ProductPage {
    const cells = new Map<string, string>();
    for (const [, label = "", content = ""] of html.matchAll(
      RegexUtils.LABELED_TABLE_CELL,
    )) {
      cells.set(decodeHTML(label).trim(), content);
    }
    const page: ProductPage = {};

    const authors = HtmlUtils.toText(cells.get(PAGE_LABELS.authors) ?? "")
      .split(RegexUtils.LIST_SEPARATOR)
      .filter((author) => author.length > 0);
    if (authors.length > 0) page.authors = authors;

    const contents = cells.get(PAGE_LABELS.originalContent)?.trim() ?? "";
    if (HtmlUtils.toText(contents)) page.originalContentHtml = contents;

    const product = [...html.matchAll(RegexUtils.JSON_LD_SCRIPT)]
      .map(([, block = ""]) => block)
      .find((block) => RegexUtils.JSON_LD_PRODUCT_TYPE.test(block));
    const coverUrl = PaniniImporterService.readJsonString(
      product?.match(RegexUtils.JSON_LD_FIRST_IMAGE)?.[1],
    );
    if (coverUrl && RegexUtils.ABSOLUTE_URL.test(coverUrl)) {
      page.coverUrl = coverUrl;
    }
    return page;
  }

  /** O texto de uma string JSON ainda com os escapes (`\/`); `undefined` se não se lê. */
  private static readJsonString(raw: string | undefined): string | undefined {
    if (raw === undefined) return;
    try {
      return JSON.parse(`"${raw}"`) as string;
    } catch {
      return;
    }
  }

  /**
   * Os atributos que voltaram de cada SKU, juntando as partes que não
   * falharam; as que falharam são subdivididas (ver `splitFailedParts`).
   * É um esforço a mais: se a própria consulta falhar, os produtos seguem
   * sem os atributos, como seguiriam sem ela.
   */
  private async recoverAttributes(
    skus: string[],
  ): Promise<Map<string, RecoveredAttributes>> {
    let products: ({ sku: string } & AttributeParts)[];
    try {
      products = await this.queryParts(ATTRIBUTE_PARTS, skus);
    } catch (error) {
      log.warn(`atributos não recuperados: ${skus.join(", ")}`, error);
      return new Map();
    }
    const recovered = new Map<string, RecoveredAttributes>();
    for (const { sku, ...parts } of products) {
      const items: PaniniAttribute[] = [];
      const failed: AttributeFilter[] = [];
      ATTRIBUTE_PARTS.forEach((filter, i) => {
        const part = parts[`${PART_ALIAS}${i}`];
        if (part) items.push(...part.items);
        else failed.push(filter);
      });
      const split = await this.splitFailedParts(sku, failed);
      recovered.set(sku, {
        items: [...items, ...split.items],
        complete: split.complete,
      });
    }
    return recovered;
  }

  /**
   * Divide cada parte que falhou em duas, pela próxima flag que ela ainda
   * não fixa, e pede as metades; a metade que falha de novo é dividida
   * outra vez. Assim, só o grupo do atributo quebrado fica de fora. Fica
   * incompleta se sobrar um grupo que nenhuma flag divide, se bater no teto
   * de consultas ou se uma consulta falhar.
   */
  private async splitFailedParts(
    sku: string,
    failed: AttributeFilter[],
  ): Promise<RecoveredAttributes> {
    const items: PaniniAttribute[] = [];
    let complete = true;
    const queue: AttributeFilter[] = [];
    const enqueueHalves = (filter: AttributeFilter) => {
      const halves = PaniniImporterService.halves(filter);
      if (halves) queue.push(...halves);
      else complete = false;
    };
    failed.forEach(enqueueHalves);

    try {
      for (let queries = 0; queue.length > 0; queries++) {
        if (queries === MAX_SPLIT_QUERIES) return { items, complete: false };
        const batch = queue.splice(0, MAX_PARTS_PER_QUERY);
        const [parts]: AttributeParts[] = await this.queryParts(batch, [sku]);
        // sem o produto na resposta, as metades não falharam: não há o que dividir
        if (!parts) return { items, complete: false };
        batch.forEach((filter, i) => {
          const part = parts[`${PART_ALIAS}${i}`];
          if (part) items.push(...part.items);
          else enqueueHalves(filter);
        });
      }
    } catch (error) {
      log.warn(`atributos de ${sku} não subdivididos`, error);
      return { items, complete: false };
    }
    return { items, complete };
  }

  /** As duas metades do filtro pela próxima flag que ele não fixa; nenhuma se já fixa todas. */
  private static halves(
    filter: AttributeFilter,
  ): [AttributeFilter, AttributeFilter] | undefined {
    const flag = ATTRIBUTE_FLAGS.find((name) => !(name in filter));
    if (!flag) return;
    return [
      { ...filter, [flag]: true },
      { ...filter, [flag]: false },
    ];
  }

  /**
   * Os atributos dos SKUs em partes, uma por filtro, cada uma no alias
   * `part0`, `part1`… A parte que falha vem `null`, com um erro no caminho
   * dela, que é tolerado.
   */
  private async queryParts(
    filters: AttributeFilter[],
    skus: string[],
  ): Promise<({ sku: string } & AttributeParts)[]> {
    const parts = filters.map((filter, i) => {
      const flags = Object.entries(filter)
        .map(([name, value]) => `${name}: ${value}`)
        .join(", ");
      return `${PART_ALIAS}${i}: custom_attributesV2(filters: { ${flags} }) { ${ATTRIBUTE_ITEMS} }`;
    });
    const query = `query ($skus: [String]) {
  products(filter: { sku: { in: $skus } }, pageSize: ${PAGE_SIZE}) {
    items {
      sku
      ${parts.join("\n      ")}
    }
  }
}`;
    await sleep(PAGE_DELAY_MS);
    const { data, errors } = await this.client.query(
      query,
      { skus },
      PaniniAttributePartsResponseSchema,
    );
    this.throwOnErrorsExcept(errors, (field) => field.startsWith(PART_ALIAS));
    return data.products.items as ({ sku: string } & AttributeParts)[];
  }

  /** Os filtros da URL no formato da API: `{ eq }`, `{ in }` e `{ from, to }`. */
  private static toGraphqlFilter({
    attributes,
    price,
  }: PaniniFilters): Record<string, GraphqlFilter> {
    const filter: Record<string, GraphqlFilter> = {};
    for (const [name, values] of Object.entries(attributes)) {
      const [first] = values;
      if (first === undefined) continue;
      filter[name] = values.length === 1 ? { eq: first } : { in: values };
    }
    if (price) filter.price = price;
    return filter;
  }

  /**
   * Resolve o caminho com `route(url:)`, seguindo redirecionamentos. Uma
   * página inexistente, institucional ou fora da loja dá
   * `import_page_not_found`.
   */
  private async resolveRoute(path: string, url: URL): Promise<ResolvedRoute> {
    let current = path;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const { data, errors } = await this.client.query(
        ROUTE_QUERY,
        { url: current },
        PaniniRouteResponseSchema,
      );
      this.throwOnErrors(errors);
      const route = data.route;
      if (!route) throw PaniniImporterService.pageNotFound(url);

      const routePath = PaniniImporterService.storePath(
        route.relative_url ?? current,
      );
      if (routePath === undefined) {
        throw PaniniImporterService.pageNotFound(url);
      }
      if (route.redirect_code !== 0) {
        current = routePath;
        continue;
      }
      if (route.type === "PRODUCT" && route.sku) {
        return { type: "PRODUCT", sku: route.sku };
      }
      if (route.type === "CATEGORY" && route.id !== undefined) {
        return { type: "CATEGORY", id: route.id };
      }
      throw PaniniImporterService.pageNotFound(url);
    }
    throw PaniniImporterService.pageNotFound(url);
  }

  /** Lança os erros do GraphQL, menos os do campo que `tolerated` aceita. */
  private throwOnErrorsExcept(
    errors: GraphqlError[],
    tolerated: (field: string) => boolean,
  ) {
    this.throwOnErrors(
      errors.filter((error) => !tolerated(String(error.path?.at(-1) ?? ""))),
    );
  }

  private throwOnErrors(errors: GraphqlError[]) {
    if (errors.length === 0) return;
    throw new ServiceUnavailableError(
      "import_source_unavailable",
      `Panini GraphQL returned errors: ${errors.map((error) => error.message).join("; ")}`,
      { context: { errors } },
    );
  }

  /** O caminho dentro da loja, ou `undefined` se a URL aponta para fora dela. */
  private static storePath(relativeUrl: string): string | undefined {
    if (!RegexUtils.ABSOLUTE_URL.test(relativeUrl)) {
      return PaniniImporterService.trimSlashes(relativeUrl);
    }
    const target = new URL(relativeUrl);
    return HOSTS.has(target.hostname)
      ? PaniniImporterService.trimSlashes(target.pathname)
      : undefined;
  }

  /** Os campos de que algum atributo não veio. */
  private static fieldsWithout(items: PaniniAttribute[]): string[] {
    const codes = new Set(items.map((item) => item.code));
    return Object.entries(FIELD_ATTRIBUTES)
      .filter(([, sources]) => sources.some((code: string) => !codes.has(code)))
      .map(([field]) => field);
  }

  /** O valor simples de um atributo do produto, se a Panini o entregou. */
  private static attributeValue(
    product: PaniniProduct,
    code: string,
  ): string | undefined {
    return PaniniImporterService.readAttributes(
      product.custom_attributesV2?.items ?? [],
    ).value(code);
  }

  private static readAttributes(items: PaniniAttribute[]): ProductAttributes {
    const byCode = new Map(items.map((item) => [item.code, item]));
    return {
      value: (code: string) => byCode.get(code)?.value || undefined,
      labels: (code: string) =>
        (byCode.get(code)?.selected_options ?? []).map(
          (option) => option.label,
        ),
    };
  }

  private static trimSlashes(path: string): string {
    return path.replace(RegexUtils.EDGE_SLASHES, "");
  }

  private static urlUnsupported(url: URL, context: Record<string, unknown>) {
    return new BadRequestError(
      "import_url_unsupported",
      `Panini URL is not a product, category or search: ${url.href}`,
      { context: { url: url.href, ...context } },
    );
  }

  private static pageNotFound(url: URL) {
    return new NotFoundError(
      "import_page_not_found",
      `Panini page not found: ${url.href}`,
      { context: { url: url.href } },
    );
  }
}
