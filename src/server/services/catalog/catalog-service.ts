import type { Filter, Sort } from "mongodb";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { Publication } from "@/server/schemas/models/publication";

/** Publications por página: divide bem em 2, 3, 4 e 6 colunas. */
const PAGE_SIZE = 24;

export type CatalogSort = "recent";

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

export type PublicationPage = {
  items: PublicationSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type CatalogDeps = {
  publications: PublicationRepository;
};

/**
 * Leitura do Catalog para as páginas: busca e lista as Publications. Não
 * escreve nada.
 */
export class CatalogService {
  /**
   * `recent`: as pré-vendas no topo, mesmo sem data ou com a data da fonte
   * já passada; depois, `releaseDate` decrescente, com a data vazia por
   * último. O `_id` desempata, para a mesma Publication não aparecer em
   * duas páginas.
   */
  private static readonly SORTS: Record<CatalogSort, Sort> = {
    recent: { isPreSale: -1, releaseDate: -1, _id: -1 },
  };

  constructor(private readonly deps: CatalogDeps) {}

  async searchPublications(query: CatalogQuery): Promise<PublicationPage> {
    const filter: Filter<Publication> = {};
    const [docs, total] = await Promise.all([
      this.deps.publications.find(filter, {
        sort: CatalogService.SORTS[query.sort],
        skip: (query.page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      }),
      this.deps.publications.count(filter),
    ]);
    return {
      items: docs.map((doc) => CatalogService.toSummary(doc)),
      total,
      page: query.page,
      pageSize: PAGE_SIZE,
      totalPages: Math.ceil(total / PAGE_SIZE),
    };
  }

  private static toSummary(doc: Publication): PublicationSummary {
    const publisherCollection = doc.publisherCollection && {
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    };
    return {
      id: doc._id.toHexString(),
      title: doc.title,
      coverUrl: doc.coverUrl,
      isPreSale: doc.isPreSale,
      pending: doc.pending,
      coverCount: 1 + doc.variants.length,
      publisherCollection,
    };
  }
}
