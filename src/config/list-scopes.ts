import type {
  CatalogScope,
  CatalogSort,
} from "@/server/schemas/catalog/catalog-query";

/**
 * As ordens das listas, pelo valor de `ordem` no endereço: a ordem que o
 * `CatalogService` recebe e a chave do rótulo em `Catalog.sort`.
 */
export const SORT_OPTIONS = {
  adicionadas: { sort: "added", label: "added" },
  recentes: { sort: "recent", label: "recent" },
  titulo: { sort: "title", label: "title" },
  numero: { sort: "number", label: "number" },
} as const satisfies Record<string, { sort: CatalogSort; label: string }>;

export type SortParam = keyof typeof SORT_OPTIONS;

type ListScopeConfig = {
  /** O endereço da página da lista. */
  path: string;
  /** As ordens que a lista oferece; a primeira é o padrão, sem `ordem` no endereço. */
  sorts: [SortParam, ...SortParam[]];
  /** O namespace dos textos da página no `pt-BR.json` (título, total, rótulo da grade). */
  messages: "Catalog" | "MyCollection" | "MyWishlist";
};

/**
 * O que muda entre as páginas que mostram Publications em cartões:
 * "Publicações" (o Catalog), "Minha coleção" e "Lista de desejos". A busca,
 * os filtros, a grade e as páginas são os mesmos.
 */
export const LIST_SCOPES: Record<CatalogScope, ListScopeConfig> = {
  catalog: {
    path: "/",
    sorts: ["recentes", "titulo", "numero"],
    messages: "Catalog",
  },
  collection: {
    path: "/minha-colecao",
    sorts: ["adicionadas", "recentes", "titulo", "numero"],
    messages: "MyCollection",
  },
  wishlist: {
    path: "/lista-de-desejos",
    sorts: ["recentes", "adicionadas", "titulo", "numero"],
    messages: "MyWishlist",
  },
};
