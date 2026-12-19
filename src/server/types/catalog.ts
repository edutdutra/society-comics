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

/** Uma Issue que a Publication reúne, como aparece na página dela. */
export type PublicationIssue = {
  seriesTitle: string;
  startYear: number | null;
  /** `null` para uma Issue sem número. */
  number: string | null;
};

/** Tudo o que a página da Publication mostra. Um dado ausente vem `null`. */
export type PublicationDetail = {
  id: string;
  title: string;
  coverUrl: string | null;
  isPreSale: boolean;
  pending: boolean;
  releaseDate: string | null;
  pages: number | null;
  binding: string | null;
  authors: string[];
  editorial: string | null;
  publisherCollection: { name: string; number: string | null } | null;
  /** O preço visto mais recentemente na fonte. */
  price: { cents: number; currency: "BRL"; seenAt: Date } | null;
  /** O produto na loja da fonte. */
  sourceUrl: string;
  variants: { sku: string; coverUrl: string | null }[];
  /** Na ordem da Publication. */
  contents: PublicationIssue[];
  /** Trechos do "Conteúdo original" não interpretados, para o aviso de pendente. */
  unparsed: string[];
};
