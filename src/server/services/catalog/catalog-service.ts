import { type Document, type Filter, ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { validate } from "@/server/errors";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import {
  type CatalogQuery,
  CatalogQuerySchema,
  type CatalogSort,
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
  private static readonly SORTS: Record<CatalogSort, Record<string, 1 | -1>> = {
    recent: { isPreSale: -1, releaseDate: -1, _id: -1 },
  };

  /** Palavras da busca que contam; as seguintes são ignoradas. */
  private static readonly MAX_WORDS = 8;

  /** O campo calculado com o grupo de relevância de cada Publication. */
  private static readonly RANK = "searchRank";

  constructor(private readonly deps: CatalogDeps) {}

  /**
   * Uma página das Publications que casam com a busca. Com texto, toda
   * palavra precisa ser o começo de algum termo de busca, e a relevância
   * vem antes da ordem escolhida (ver `rankByRelevance`).
   */
  async searchPublications(input: CatalogQuery): Promise<PublicationPage> {
    const query = validate(CatalogQuerySchema, input);
    // cada palavra vira uma regex no banco: as repetidas e as excedentes saem
    const words = [...new Set(TextUtils.toSearchWords(query.text ?? ""))].slice(
      0,
      CatalogService.MAX_WORDS,
    );
    const filter = CatalogService.wordsFilter(words);
    const sort = CatalogService.SORTS[query.sort];
    const ranking = CatalogService.rankByRelevance(words);
    let order: Record<string, 1 | -1> = sort;
    if (ranking.length > 0) order = { [CatalogService.RANK]: 1, ...sort };

    const [docs, total] = await Promise.all([
      this.deps.publications.aggregate([
        { $match: filter },
        ...ranking,
        { $sort: order },
        { $skip: (query.page - 1) * CatalogService.PAGE_SIZE },
        { $limit: CatalogService.PAGE_SIZE },
      ]),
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

  /**
   * Toda palavra precisa ser o começo de algum termo de busca. As palavras
   * só têm letras e números (`TextUtils.toSearchWords`), então não há o que
   * escapar na regex; ancorada no começo, ela usa o índice de `search.terms`.
   */
  private static wordsFilter(words: string[]): Filter<Publication> {
    if (words.length === 0) return {};
    return {
      $and: words.map((word) => ({ "search.terms": { $regex: `^${word}` } })),
    };
  }

  /**
   * Os grupos de relevância, do mais parecido para o menos: 0, título que
   * começa com o texto; 1, título com todas as palavras; 2, o resto (casou
   * por Publisher Collection, autor, Series ou ISBN). Sem texto, nada.
   */
  private static rankByRelevance(words: string[]): Document[] {
    if (words.length === 0) return [];
    const titleHas = (regex: string) => ({
      $regexMatch: { input: "$search.title", regex },
    });
    return [
      {
        $addFields: {
          // `$cond` em lista: o `$switch` pede uma chave `then`, que o
          // JavaScript confunde com uma Promise
          [CatalogService.RANK]: {
            $cond: [
              titleHas(`^${words.join(" ")}`),
              0,
              {
                $cond: [
                  { $and: words.map((word) => titleHas(`(^| )${word}`)) },
                  1,
                  2,
                ],
              },
            ],
          },
        },
      },
    ];
  }
}
