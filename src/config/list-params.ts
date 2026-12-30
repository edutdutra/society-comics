import { z } from "zod";
import { LIST_SCOPES, SORT_OPTIONS } from "@/config/list-scopes";
import { UrlParamSchemas } from "@/lib/url-param-schemas";
import {
  CATALOG_TEXT_MAX_LENGTH,
  CatalogPageSchema,
  type CatalogQuery,
  CatalogQuerySchema,
  type CatalogScope,
} from "@/server/schemas/catalog/catalog-query";

/**
 * Os parâmetros do endereço das listas, pelo campo da busca que cada um
 * preenche. A busca do cabeçalho, os filtros, a paginação e a leitura da
 * página usam estes nomes.
 */
export const LIST_PARAMS = {
  text: "busca",
  publisherCollection: "colecao",
  preSale: "pre-venda",
  pending: "pendentes",
  owned: "tenho",
  sort: "ordem",
  page: "pagina",
} as const;

/**
 * Os valores de `tenho` no endereço ("Tenho / Não tenho", só em
 * "Publicações"): o `owned` que o `CatalogService` recebe e a chave do
 * rótulo em `Catalog.filters.owned`.
 */
export const OWNED_OPTIONS = {
  sim: { owned: true, label: "owned" },
  nao: { owned: false, label: "notOwned" },
} as const satisfies Record<string, { owned: boolean; label: string }>;

export type OwnedParam = keyof typeof OWNED_OPTIONS;

const OWNED_PARAMS = Object.keys(OWNED_OPTIONS) as [
  OwnedParam,
  ...OwnedParam[],
];

const { CHECKED, DIGITS, ignoreInvalid } = UrlParamSchemas;

/**
 * Do endereço para a busca de uma lista. `ordem` aceita só as ordens da
 * lista, e sem ela vale a primeira; `tenho` só vale em "Publicações"; um
 * valor inválido é ignorado.
 */
const listQuerySchema = (scope: CatalogScope) => {
  const { sorts } = LIST_SCOPES[scope];
  const [defaultSort] = sorts;
  return z
    .object({
      [LIST_PARAMS.text]: ignoreInvalid(
        z
          .string()
          .trim()
          .min(1)
          .transform((text) => text.slice(0, CATALOG_TEXT_MAX_LENGTH)),
      ),
      [LIST_PARAMS.publisherCollection]: ignoreInvalid(
        CatalogQuerySchema.shape.publisherCollection,
      ),
      [LIST_PARAMS.preSale]: ignoreInvalid(CHECKED),
      [LIST_PARAMS.pending]: ignoreInvalid(CHECKED),
      [LIST_PARAMS.owned]: ignoreInvalid(
        z.enum(OWNED_PARAMS).transform((owned) => OWNED_OPTIONS[owned].owned),
      ),
      [LIST_PARAMS.sort]: z
        .enum(sorts)
        .catch(defaultSort)
        .transform((sort) => SORT_OPTIONS[sort].sort),
      [LIST_PARAMS.page]: DIGITS.pipe(CatalogPageSchema).catch(1),
    })
    .transform((params): CatalogQuery => {
      // nas listas pessoais, tudo é do usuário: o filtro não existe
      let owned: boolean | undefined;
      if (scope === "catalog") owned = params[LIST_PARAMS.owned];
      return {
        scope,
        text: params[LIST_PARAMS.text],
        publisherCollection: params[LIST_PARAMS.publisherCollection],
        preSale: params[LIST_PARAMS.preSale],
        pending: params[LIST_PARAMS.pending],
        owned,
        sort: params[LIST_PARAMS.sort],
        page: params[LIST_PARAMS.page],
      };
    });
};

/** A leitura do endereço de cada lista: `LIST_QUERY_SCHEMAS[scope].parse(params)`. */
export const LIST_QUERY_SCHEMAS = {
  catalog: listQuerySchema("catalog"),
  collection: listQuerySchema("collection"),
  wishlist: listQuerySchema("wishlist"),
} satisfies Record<CatalogScope, ReturnType<typeof listQuerySchema>>;
