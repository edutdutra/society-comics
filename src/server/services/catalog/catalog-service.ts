import { type Filter, ObjectId, type Sort } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type {
  CatalogQuery,
  CatalogSort,
} from "@/server/schemas/catalog/catalog-query";
import {
  type PublicationDetail,
  PublicationDetailFromDocumentSchema,
} from "@/server/schemas/catalog/publication-detail";
import {
  type PublicationPage,
  PublicationPageFromResultSchema,
} from "@/server/schemas/catalog/publication-page";
import type { Publication } from "@/server/schemas/models/publication";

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
    return PublicationPageFromResultSchema.parse({
      items: docs,
      total,
      page: query.page,
      pageSize: CatalogService.PAGE_SIZE,
    });
  }

  /** A Publication para a página dela, ou `null` se o id é inválido, não existe ou foi apagada. */
  async getPublication(id: string): Promise<PublicationDetail | null> {
    if (!RegexUtils.OBJECT_ID_HEX.test(id)) return null;
    const doc = await this.deps.publications.findById(new ObjectId(id));
    if (!doc) return null;

    return PublicationDetailFromDocumentSchema.parse(doc);
  }
}
