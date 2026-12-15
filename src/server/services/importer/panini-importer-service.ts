import {
  BadRequestError,
  NotFoundError,
  ServiceUnavailableError,
} from "@/server/errors";
import type { ImportRecordInput } from "@/server/schemas/importer/import-record";
import {
  type PaniniAttribute,
  type PaniniProduct,
  PaniniProductsResponseSchema,
  PaniniRouteResponseSchema,
} from "@/server/schemas/importer/panini";
import {
  type ImporterDeps,
  ImporterService,
} from "@/server/services/importer/importer-service";
import {
  type GraphqlError,
  PaniniGraphqlClient,
} from "@/server/services/importer/panini-graphql-client";

/** O que a URL da Panini pede para importar. A busca entra com as listagens. */
export type PaniniTarget = { kind: "path"; path: string };

const HOSTS = new Set(["panini.com.br", "www.panini.com.br"]);
const SEARCH_PATH = "catalogsearch/result";
/** Quantos redirecionamentos seguir antes de desistir. */
const MAX_REDIRECTS = 3;

/** Barras no começo e no fim do caminho. */
const EDGE_SLASHES_REGEX = /^\/+|\/+$/g;
/** Parâmetros de rastreio, que não mudam o que a URL mostra. */
const TRACKING_PARAM_REGEX = /^(?:utm_.+|gclid|fbclid)$/;
/** Uma URL absoluta, com esquema (`https:`, `mailto:`…). */
const ABSOLUTE_URL_REGEX = /^[a-z][a-z\d+.-]*:/i;
/** Data `AAAA-MM-DD`, com ou sem horário depois. */
const DATE_PREFIX_REGEX = /^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/;

/**
 * Campos da Publication que só vêm em `custom_attributesV2`. Quando a
 * Panini não entrega os atributos, todos eles faltam.
 */
const ATTRIBUTE_FIELDS = [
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
];
/** Rótulo que a Panini usa quando não sabe a encadernação. */
const UNKNOWN_BINDING = "Não disponível";

const ROUTE_QUERY = `query ($url: String!) {
  route(url: $url) {
    type
    relative_url
    redirect_code
    ... on ProductInterface { sku }
  }
}`;

/** Sem `description` nem `short_description`: a sinopse nunca é pedida. */
const PRODUCT_QUERY = `query ($sku: String!) {
  products(filter: { sku: { eq: $sku } }) {
    items {
      sku
      name
      url_key
      price_range { minimum_price { regular_price { value currency } } }
      custom_attributesV2 {
        items {
          code
          ... on AttributeValue { value }
          ... on AttributeSelectedOptions { selected_options { label } }
        }
      }
    }
  }
}`;

export class PaniniImporterService extends ImporterService {
  readonly source = "panini";

  constructor(
    deps: ImporterDeps,
    private readonly client = new PaniniGraphqlClient(),
  ) {
    super(deps);
  }

  /**
   * Lê a URL de uma página da Panini. Só a API sabe se o caminho é de um
   * produto ou de uma categoria: isso se resolve na busca. Por enquanto
   * só produto: filtros, busca e a página inicial dão
   * `import_url_unsupported` (a fatia de listagens os aceita).
   */
  static parseUrl(url: URL): PaniniTarget {
    const path = PaniniImporterService.trimSlashes(url.pathname);
    const params = [...url.searchParams.keys()].filter(
      (name) => !TRACKING_PARAM_REGEX.test(name),
    );
    if (path === "" || path === SEARCH_PATH || params.length > 0) {
      throw PaniniImporterService.urlUnsupported(url, { params });
    }
    return { kind: "path", path };
  }

  /**
   * Converte um produto da Panini no registro de importação. A sinopse fica
   * de fora. Um atributo que veio num formato ilegível vai para
   * `missingFields`, em vez de derrubar o registro.
   */
  static toRecord(product: PaniniProduct): ImportRecordInput {
    const attributes = PaniniImporterService.readAttributes(
      product.custom_attributesV2?.items ?? [],
    );
    const unreadable: string[] = [];

    const rawPages = attributes.value("pages");
    const pages = rawPages === undefined ? undefined : Number(rawPages);
    const validPages =
      pages !== undefined && Number.isInteger(pages) && pages > 0
        ? pages
        : undefined;
    if (rawPages !== undefined && validPages === undefined) {
      unreadable.push("pages");
    }

    const rawDate = attributes.value("release_date");
    const releaseDate = rawDate?.match(DATE_PREFIX_REGEX)?.[1];
    if (rawDate !== undefined && releaseDate === undefined) {
      unreadable.push("releaseDate");
    }

    const collectionCode = attributes.value("collection_code");
    const collectionName = attributes.value("collection");
    const binding = attributes.labels("binding_description")[0];
    const price = product.price_range?.minimum_price?.regular_price?.value;

    return {
      sku: product.sku,
      urlKey: product.url_key,
      title: product.name,
      isbn: attributes.value("isbn"),
      sourceCollection:
        collectionCode && collectionName
          ? { code: collectionCode, name: collectionName }
          : undefined,
      sourceCollectionNumber: attributes.value("number"),
      pages: validPages,
      binding: binding === UNKNOWN_BINDING ? undefined : binding,
      releaseDate,
      authors: attributes.labels("author"),
      editorial: attributes.labels("editorial")[0],
      isPreSale:
        attributes.value("is_pre_sale") === "1" ||
        attributes.value("erp_product_type") === "pre_sale",
      coverUrl: attributes.value("cloudimage_base_image_full"),
      price:
        typeof price === "number"
          ? { cents: Math.round(price * 100), currency: "BRL" }
          : undefined,
      originalContentHtml: attributes.value("product_contains"),
      missingFields: product.custom_attributesV2
        ? unreadable
        : [...ATTRIBUTE_FIELDS],
    };
  }

  canHandle(url: URL): boolean {
    return HOSTS.has(url.hostname);
  }

  protected async fetchRecords(url: URL): Promise<unknown[]> {
    const target = PaniniImporterService.parseUrl(url);
    const sku = await this.resolveProductSku(target.path, url);
    const { data, errors } = await this.client.query(
      PRODUCT_QUERY,
      { sku },
      PaniniProductsResponseSchema,
    );
    // Erro só em `custom_attributesV2` é tolerado: os campos vão para `missingFields`.
    this.throwOnErrors(
      errors.filter((error) => error.path?.at(-1) !== "custom_attributesV2"),
    );

    const products = data.products.items.filter(
      (product) => product.sku === sku,
    );
    if (products.length === 0) {
      throw PaniniImporterService.pageNotFound(url);
    }
    return products.map((product) => PaniniImporterService.toRecord(product));
  }

  /**
   * Resolve o caminho com `route(url:)`, seguindo redirecionamentos. Uma
   * categoria dá `import_url_unsupported` até a fatia de listagens; uma
   * página inexistente, institucional ou fora da loja dá
   * `import_page_not_found`.
   */
  private async resolveProductSku(path: string, url: URL): Promise<string> {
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
      if (route.type === "PRODUCT" && route.sku) return route.sku;
      if (route.type === "CATEGORY") {
        throw PaniniImporterService.urlUnsupported(url, { type: route.type });
      }
      throw PaniniImporterService.pageNotFound(url);
    }
    throw PaniniImporterService.pageNotFound(url);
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
    if (!ABSOLUTE_URL_REGEX.test(relativeUrl)) {
      return PaniniImporterService.trimSlashes(relativeUrl);
    }
    const target = new URL(relativeUrl);
    return HOSTS.has(target.hostname)
      ? PaniniImporterService.trimSlashes(target.pathname)
      : undefined;
  }

  private static readAttributes(items: PaniniAttribute[]) {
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
    return path.replace(EDGE_SLASHES_REGEX, "");
  }

  private static urlUnsupported(url: URL, context: Record<string, unknown>) {
    return new BadRequestError(
      "import_url_unsupported",
      `Only Panini product URLs are supported: ${url.href}`,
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
