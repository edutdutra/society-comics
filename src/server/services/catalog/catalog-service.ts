import { type Document, type Filter, ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { validate } from "@/server/errors";
import type { IssueRepository } from "@/server/repositories/issue-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { SeriesRepository } from "@/server/repositories/series-repository";
import {
  type CatalogQuery,
  CatalogQuerySchema,
  type CatalogSort,
} from "@/server/schemas/catalog/catalog-query";
import {
  type FilterOptions,
  FilterOptionsFromResultSchema,
} from "@/server/schemas/catalog/filter-options";
import {
  type PublicationDetail,
  PublicationDetailFromDocumentSchema,
} from "@/server/schemas/catalog/publication-detail";
import {
  type PublicationPage,
  PublicationPageFromResultSchema,
} from "@/server/schemas/catalog/publication-page";
import type { Publication } from "@/server/schemas/models/publication";
import type { Series } from "@/server/schemas/models/series";
import {
  type IssueCandidate,
  OriginalContentParser,
} from "@/server/services/importer/original-content-parser";

/** Como uma ordem se monta na consulta. */
type SortPlan = {
  /** Campos calculados antes de ordenar. */
  fields?: Document;
  sort: Record<string, 1 | -1>;
};

/** O número na Publisher Collection como inteiro; `null` se não há ou não é um. */
const COLLECTION_NUMBER = {
  $convert: {
    input: "$publisherCollection.number",
    to: "int",
    onError: null,
    onNull: null,
  },
};

export type CatalogDeps = {
  series: SeriesRepository;
  issues: IssueRepository;
  publications: PublicationRepository;
};

/**
 * Leitura do Catalog para as páginas: busca e lista as Publications. Não
 * escreve nada.
 */
export class CatalogService {
  /** Publications por página: divide bem em 2, 3, 4 e 6 colunas. */
  static readonly PAGE_SIZE = 24;

  /** Os campos calculados da ordem `number`. */
  private static readonly NUMBER_FIELDS = {
    noCollection: "noCollection",
    noNumber: "noNumber",
    number: "collectionNumber",
  };

  /**
   * As ordens. O `_id` desempata, para a mesma Publication não aparecer em
   * duas páginas.
   * - `recent`: as pré-vendas no topo, mesmo sem data ou com a data da
   *   fonte já passada; depois, `releaseDate` decrescente, com a data vazia
   *   por último.
   * - `title`: `search.title`, já sem acentos nem caixa.
   * - `number`: o nome da Publisher Collection (`search.collection`, sem
   *   acentos nem caixa; o código separa duas com o mesmo nome) e, dentro
   *   dela, o número pelo valor (`10` depois de `9`). Sem número, e depois
   *   sem coleção, por último.
   */
  private static readonly SORTS: Record<CatalogSort, SortPlan> = {
    recent: { sort: { isPreSale: -1, releaseDate: -1, _id: -1 } },
    title: { sort: { "search.title": 1, _id: 1 } },
    number: {
      fields: {
        [CatalogService.NUMBER_FIELDS.noCollection]: {
          $eq: [{ $ifNull: ["$publisherCollection", null] }, null],
        },
        [CatalogService.NUMBER_FIELDS.noNumber]: {
          $eq: [COLLECTION_NUMBER, null],
        },
        [CatalogService.NUMBER_FIELDS.number]: COLLECTION_NUMBER,
      },
      sort: {
        [CatalogService.NUMBER_FIELDS.noCollection]: 1,
        "search.collection": 1,
        "publisherCollection.code": 1,
        [CatalogService.NUMBER_FIELDS.noNumber]: 1,
        [CatalogService.NUMBER_FIELDS.number]: 1,
        "publisherCollection.number": 1,
        _id: 1,
      },
    },
  };

  /** Palavras da busca que contam; as seguintes são ignoradas. */
  private static readonly MAX_WORDS = 8;

  /** O campo calculado com o grupo de relevância de cada Publication. */
  private static readonly RANK = "searchRank";

  /** O campo calculado com a Issue que casou com a busca (a linha "Contém"). */
  private static readonly MATCHED_ISSUE = "matchedIssue";

  constructor(private readonly deps: CatalogDeps) {}

  /**
   * Uma página das Publications que casam com a busca. Com texto, toda
   * palavra precisa ser o começo de algum termo de busca; se o texto também
   * se lê como Issue, entram as Publications que a reúnem, mesmo sem casar
   * as palavras (ver `matchingIssueIds`). A relevância vem antes da ordem
   * escolhida (ver `rankByRelevance`).
   */
  async searchPublications(input: CatalogQuery): Promise<PublicationPage> {
    const query = validate(CatalogQuerySchema, input);
    // cada palavra vira uma regex no banco: as repetidas e as excedentes saem
    const words = [...new Set(TextUtils.toSearchWords(query.text ?? ""))].slice(
      0,
      CatalogService.MAX_WORDS,
    );
    const issueIds = await this.matchingIssueIds(query.text ?? "");
    const filter = CatalogService.allOf([
      CatalogService.searchFilter(words, issueIds),
      ...CatalogService.chosenFilters(query),
    ]);
    const plan = CatalogService.SORTS[query.sort];
    const ranking = CatalogService.rankByRelevance(words, issueIds);
    let order = plan.sort;
    if (ranking.length > 0) order = { [CatalogService.RANK]: 1, ...plan.sort };
    const sortFields: Document[] = [];
    if (plan.fields) sortFields.push({ $addFields: plan.fields });

    const [docs, total] = await Promise.all([
      this.deps.publications.aggregate([
        { $match: filter },
        ...ranking,
        ...sortFields,
        { $sort: order },
        { $skip: (query.page - 1) * CatalogService.PAGE_SIZE },
        { $limit: CatalogService.PAGE_SIZE },
        ...CatalogService.addMatchedIssue(issueIds),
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

  /**
   * Os valores que os filtros oferecem: só os que existem nas Publications
   * não apagadas. Um `$facet` lê a coleção uma vez para os quatro.
   */
  async filterOptions(): Promise<FilterOptions> {
    const distinct = (field: string) => [
      { $match: { [field]: { $type: "string" } } },
      { $group: { _id: `$${field}` } },
    ];
    const [result] = await this.deps.publications.aggregate([
      {
        $facet: {
          publisherCollections: [
            { $match: { "publisherCollection.code": { $type: "string" } } },
            // com nomes diferentes para o mesmo código, vale o mais recente
            { $sort: { updatedAt: -1, _id: -1 } },
            {
              $group: {
                _id: "$publisherCollection.code",
                name: { $first: "$publisherCollection.name" },
              },
            },
          ],
          years: [
            { $match: { releaseDate: { $type: "string" } } },
            { $group: { _id: { $substrBytes: ["$releaseDate", 0, 4] } } },
          ],
          bindings: distinct("binding"),
          editorials: distinct("editorial"),
        },
      },
    ]);
    return FilterOptionsFromResultSchema.parse(result);
  }

  /** A Publication para a página dela, ou `null` se o id é inválido, não existe ou foi apagada. */
  async getPublication(id: string): Promise<PublicationDetail | null> {
    if (!RegexUtils.OBJECT_ID_HEX.test(id)) return null;
    const doc = await this.deps.publications.findById(new ObjectId(id));
    if (!doc) return null;

    return PublicationDetailFromDocumentSchema.parse(doc);
  }

  /**
   * As Issues que o texto nomeia, se ele se lê como uma só Issue com número
   * (`Batman (2016) 45`). Com o ano, a Series é a da chave ou de uma Series
   * Alias; sem o ano (`Batman 45`), vale qualquer ano.
   */
  private async matchingIssueIds(text: string): Promise<ObjectId[]> {
    const { candidates } = OriginalContentParser.parse(text);
    const [candidate] = candidates;
    if (candidates.length !== 1 || !candidate?.number) return [];

    const series = await this.seriesOf(candidate);
    const issues = await this.deps.issues.findBySeriesAndNumber(
      series.map((s) => s._id),
      candidate.number,
    );
    return issues.map((issue) => issue._id);
  }

  /**
   * As Series que o candidato nomeia. Sem o ano, a chave sem ano
   * (`batman|`) é o começo das chaves de todos os anos.
   */
  private seriesOf({ title, startYear }: IssueCandidate): Promise<Series[]> {
    const key = OriginalContentParser.seriesKey(title, startYear);
    if (startYear === null) return this.deps.series.findByKeyPrefix(key);
    return this.deps.series.findByKeysOrAliases([key]);
  }

  /** Os filtros escolhidos na página, cada um uma condição. */
  private static chosenFilters(query: CatalogQuery): Filter<Publication>[] {
    const filters: Filter<Publication>[] = [];
    if (query.publisherCollection) {
      filters.push({ "publisherCollection.code": query.publisherCollection });
    }
    if (query.year) {
      // `releaseDate` é `AAAA-MM-DD`: a ordem do texto é a das datas
      filters.push({
        releaseDate: {
          $gte: `${query.year}-01-01`,
          $lte: `${query.year}-12-31`,
        },
      });
    }
    if (query.binding) filters.push({ binding: query.binding });
    if (query.editorial) filters.push({ editorial: query.editorial });
    if (query.preSale) filters.push({ isPreSale: true });
    if (query.pending) filters.push({ pending: true });
    return filters;
  }

  /** Todas as condições; as vazias (`{}`, sem texto) não entram. */
  private static allOf(filters: Filter<Publication>[]): Filter<Publication> {
    const conditions = filters.filter((f) => Object.keys(f).length > 0);
    if (conditions.length === 0) return {};
    if (conditions.length === 1) return conditions[0] ?? {};
    return { $and: conditions };
  }

  /** Casam as palavras ou reúnem alguma das Issues achadas. */
  private static searchFilter(
    words: string[],
    issueIds: ObjectId[],
  ): Filter<Publication> {
    const byWords = CatalogService.wordsFilter(words);
    if (issueIds.length === 0) return byWords;
    return { $or: [byWords, { "contents.issueId": { $in: issueIds } }] };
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
   * Os grupos de relevância, do mais parecido para o menos: 0, reúne uma
   * Issue achada; 1, título que começa com o texto; 2, título com todas as
   * palavras; 3, o resto (casou por Publisher Collection, autor, Series ou
   * ISBN). Sem texto, nada.
   */
  private static rankByRelevance(
    words: string[],
    issueIds: ObjectId[],
  ): Document[] {
    if (words.length === 0) return [];
    const titleHas = (regex: string) => ({
      $regexMatch: { input: "$search.title", regex },
    });
    // `$cond` em lista: o `$switch` pede uma chave `then`, que o
    // JavaScript confunde com uma Promise
    const byWords = {
      $cond: [
        titleHas(`^${words.join(" ")}`),
        1,
        {
          $cond: [
            { $and: words.map((word) => titleHas(`(^| )${word}`)) },
            2,
            3,
          ],
        },
      ],
    };
    let rank: Document = byWords;
    if (issueIds.length > 0) {
      rank = { $cond: [CatalogService.hasIssue(issueIds), 0, byWords] };
    }
    return [{ $addFields: { [CatalogService.RANK]: rank } }];
  }

  /** Se a Publication reúne alguma das Issues. */
  private static hasIssue(issueIds: ObjectId[]): Document {
    // um documento gravado antes de `contents` existir não o tem
    const ids = { $ifNull: ["$contents.issueId", []] };
    return { $gt: [{ $size: { $setIntersection: [ids, issueIds] } }, 0] };
  }

  /**
   * Guarda em `matchedIssue` a primeira Issue achada que a Publication
   * reúne, na ordem dela; sem nenhuma, o campo fica de fora.
   */
  private static addMatchedIssue(issueIds: ObjectId[]): Document[] {
    if (issueIds.length === 0) return [];
    const matching = {
      $filter: {
        input: { $ifNull: ["$contents", []] },
        cond: { $in: ["$$this.issueId", issueIds] },
      },
    };
    return [
      {
        $addFields: {
          [CatalogService.MATCHED_ISSUE]: { $arrayElemAt: [matching, 0] },
        },
      },
    ];
  }
}
