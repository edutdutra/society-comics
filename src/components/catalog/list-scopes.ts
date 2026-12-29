import type {
  CatalogScope,
  CatalogSort,
} from "@/server/schemas/catalog/catalog-query";

/** O valor de `ordem` no endereço para cada ordem. */
export const SORT_PARAMS = {
  adicionadas: "added",
  recentes: "recent",
  titulo: "title",
  numero: "number",
} as const satisfies Record<string, CatalogSort>;

export type SortParam = keyof typeof SORT_PARAMS;

type ListScopeConfig = {
  /** O endereço da página da lista. */
  path: string;
  /** As ordens que a lista oferece; a primeira é o padrão, sem `ordem` no endereço. */
  sorts: [SortParam, ...SortParam[]];
};

/**
 * O que muda entre as páginas que mostram Publications em cartões:
 * "Publicações" (o Catalog) e "Minha coleção". A busca, os filtros, a grade
 * e as páginas são os mesmos.
 */
export const LIST_SCOPES: Record<CatalogScope, ListScopeConfig> = {
  catalog: { path: "/", sorts: ["recentes", "titulo", "numero"] },
  collection: {
    path: "/minha-colecao",
    sorts: ["adicionadas", "recentes", "titulo", "numero"],
  },
};
