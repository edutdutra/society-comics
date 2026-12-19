/** Ordens da lista de Publications. As de título e número entram na #29. */
export type CatalogSort = "recent";

/** O que a página de Publicações pede ao `CatalogService`. */
export type CatalogQuery = {
  sort: CatalogSort;
  /** A partir de 1. */
  page: number;
};

/** Uma Publication como aparece na lista. */
export type PublicationSummary = {
  id: string;
  title: string;
  coverUrl: string | null;
  isPreSale: boolean;
  pending: boolean;
  /** A capa principal mais as variantes. */
  coverCount: number;
  publisherCollection: { name: string; number: string | null } | null;
};

/** Uma página da lista, com o total de Publications que casam com a busca. */
export type PublicationPage = {
  items: PublicationSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};
