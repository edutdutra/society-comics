import { type Filter, ObjectId, type Sort } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { Publication } from "@/server/schemas/models/publication";
import type {
  CatalogQuery,
  CatalogSort,
  PublicationDetail,
  PublicationPage,
  PublicationSummary,
} from "@/server/types/catalog";

export type CatalogDeps = {
  publications: PublicationRepository;
};

/**
 * Leitura do Catalog para as páginas: busca e lista as Publications. Não
 * escreve nada.
 */
export class CatalogService {
  /** Publications por página: divide bem em 2, 3, 4 e 6 colunas. */
  static readonly PAGE_SIZE = 24;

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
        skip: (query.page - 1) * CatalogService.PAGE_SIZE,
        limit: CatalogService.PAGE_SIZE,
      }),
      this.deps.publications.count(filter),
    ]);
    return {
      items: docs.map((doc) => CatalogService.toSummary(doc)),
      total,
      page: query.page,
      pageSize: CatalogService.PAGE_SIZE,
      totalPages: Math.ceil(total / CatalogService.PAGE_SIZE),
    };
  }

  /** A Publication para a página dela, ou `null` se o id é inválido, não existe ou foi apagada. */
  async getPublication(id: string): Promise<PublicationDetail | null> {
    if (!RegexUtils.OBJECT_ID_HEX.test(id)) return null;
    const doc = await this.deps.publications.findById(new ObjectId(id));
    if (!doc) return null;

    const latestPrice = doc.prices.reduce<Publication["prices"][number] | null>(
      (latest, entry) => {
        if (latest && latest.seenAt >= entry.seenAt) return latest;
        return entry;
      },
      null,
    );
    const price = latestPrice && {
      cents: latestPrice.cents,
      currency: latestPrice.currency,
      seenAt: latestPrice.seenAt,
    };
    const publisherCollection = doc.publisherCollection && {
      name: doc.publisherCollection.name,
      number: doc.publisherCollection.number,
    };
    const contents = doc.contents.map((issue) => ({
      seriesTitle: issue.series.title,
      startYear: issue.series.startYear,
      number: issue.number,
    }));
    const variants = doc.variants.map((variant) => ({
      sku: variant.sku,
      coverUrl: variant.coverUrl,
    }));
    return {
      id: doc._id.toHexString(),
      title: doc.title,
      coverUrl: doc.coverUrl,
      isPreSale: doc.isPreSale,
      pending: doc.pending,
      releaseDate: doc.releaseDate,
      pages: doc.pages,
      binding: doc.binding,
      authors: doc.authors,
      editorial: doc.editorial,
      publisherCollection,
      price,
      sourceUrl: doc.source.url,
      variants,
      contents,
      unparsed: doc.originalContent.unparsed,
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
