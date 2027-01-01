import { type Document, type Filter, ObjectId, type Sort } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { TextUtils } from "@/lib/text-utils";
import { UnauthorizedError, validate } from "@/server/errors";
import { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import type { FollowedCollectionRepository } from "@/server/repositories/followed-collection-repository";
import type { IssueRepository } from "@/server/repositories/issue-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { SeriesRepository } from "@/server/repositories/series-repository";
import { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import {
  type CatalogQuery,
  type CatalogQueryInput,
  CatalogQuerySchema,
  type CatalogScope,
  type CatalogSort,
  type PersonalScope,
} from "@/server/schemas/catalog/catalog-query";
import {
  type FilterOptions,
  FilterOptionsFromValuesSchema,
} from "@/server/schemas/catalog/filter-options";
import {
  type PublicationDetail,
  PublicationDetailFromDocumentSchema,
} from "@/server/schemas/catalog/publication-detail";
import {
  type PublicationPage,
  PublicationPageFromResultSchema,
} from "@/server/schemas/catalog/publication-page";
import {
  type PublicationSummary,
  PublicationSummaryFromDocumentSchema,
} from "@/server/schemas/catalog/publication-summary";
import type { CollectionItem } from "@/server/schemas/models/collection-item";
import type { Publication } from "@/server/schemas/models/publication";
import type { Series } from "@/server/schemas/models/series";
import type { WishlistItem } from "@/server/schemas/models/wishlist-item";
import {
  type IssueCandidate,
  OriginalContentParser,
} from "@/server/services/importer/original-content-parser";

/** Um documento lido do banco: o mínimo que `withPersonalState` precisa. */
type Identified = { _id: ObjectId };

/**
 * O documento com o estado das listas de quem vê: `owned`, se tem alguma
 * capa da Publication, `onOrder`, se todas as que tem estão a caminho, e
 * `wanted`, se quer alguma (ou qualquer uma).
 */
type WithPersonalState<P extends Identified> = P & {
  owned: boolean;
  onOrder: boolean;
  wanted: boolean;
};

export type CatalogDeps = {
  series: SeriesRepository;
  issues: IssueRepository;
  publications: PublicationRepository;
  collectionItems: CollectionItemRepository;
  wishlistItems: WishlistItemRepository;
  followedCollections: FollowedCollectionRepository;
};

/**
 * Leitura do Catalog para as páginas: busca e lista as Publications. Não
 * escreve nada.
 */
export class CatalogService {
  /** Publications por página: divide bem em 2, 3, 4 e 6 colunas. */
  static readonly PAGE_SIZE = 24;

  /**
   * As ordens. O `_id` desempata, para a mesma Publication não aparecer em
   * duas páginas.
   * - `recent`: as pré-vendas no topo, mesmo sem data ou com a data da
   *   fonte já passada; depois, `releaseDate` decrescente, com a data vazia
   *   por último.
   * - `title`: `search.title`, já sem acentos nem caixa; o mesmo título
   *   (as Publications de uma coleção) segue o número.
   * - `number`: `search.collection` (o código separa duas coleções com o
   *   mesmo nome) e `search.number`, o número como inteiro.
   * - `added`: só nas listas pessoais, pelo `addedAt` do item, do último
   *   adicionado para o primeiro.
   */
  private static readonly SORTS: Record<CatalogSort, Record<string, 1 | -1>> = {
    recent: { isPreSale: -1, releaseDate: -1, _id: -1 },
    title: { "search.title": 1, "search.number": 1, _id: 1 },
    number: {
      "search.collection": 1,
      "publisherCollection.code": 1,
      "search.number": 1,
      _id: 1,
    },
    added: { "listItem.addedAt": -1, _id: -1 },
  };

  /**
   * O campo com o item da lista pessoal, um por linha; o resumo o lê com
   * esse nome (`PublicationSummaryFromDocumentSchema`).
   */
  private static readonly LIST_ITEM = "listItem";

  /** A coleção do Mongo de cada lista pessoal. */
  private static readonly LIST_COLLECTIONS: Record<PersonalScope, string> = {
    collection: CollectionItemRepository.COLLECTION,
    wishlist: WishlistItemRepository.COLLECTION,
  };

  /** Palavras da busca que contam; as seguintes são ignoradas. */
  private static readonly MAX_WORDS = 8;

  /** O campo calculado com um item ativo de quem vê, para o filtro `owned`. */
  private static readonly OWNED_ITEM = "ownedItem";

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
   *
   * Numa lista pessoal, a busca é a mesma, e cada Publication vira uma
   * linha por item ativo de quem vê (ver `listItems`): a ordem, as páginas
   * e o total valem sobre os itens. No Catalog, `owned` guarda só as que
   * quem vê tem, ou só as que não tem (ver `ownedFilter`).
   */
  async searchPublications(
    input: CatalogQueryInput,
    userId: ObjectId | null,
  ): Promise<PublicationPage> {
    const query = validate(CatalogQuerySchema, input);
    let viewer: ObjectId | null = null;
    if (query.scope !== "catalog" || query.owned !== undefined) {
      viewer = CatalogService.signedIn(userId);
    }
    // cada palavra vira uma regex no banco: as repetidas e as excedentes saem
    const words = [...new Set(TextUtils.toSearchWords(query.text ?? ""))].slice(
      0,
      CatalogService.MAX_WORDS,
    );
    const issueIds = await this.matchingIssueIds(query.text ?? "");
    const filter = {
      $and: [
        CatalogService.searchFilter(words, issueIds),
        CatalogService.chosenFilters(query),
      ],
    };
    const ranking = CatalogService.rankByRelevance(words, issueIds);
    // o que depende das listas de quem vê: filtra (ou multiplica) as linhas
    const personal = [
      ...CatalogService.ownedFilter(query.owned, viewer),
      ...CatalogService.listItems(query, viewer),
      ...(await this.nextPurchaseFilter(query.nextPurchase, viewer)),
    ];
    const order = CatalogService.orderOf(query, ranking.length > 0);

    const [docs, total] = await Promise.all([
      this.deps.publications.aggregate<Identified>([
        { $match: filter },
        ...personal,
        ...ranking,
        { $sort: order },
        { $skip: (query.page - 1) * CatalogService.PAGE_SIZE },
        { $limit: CatalogService.PAGE_SIZE },
        ...CatalogService.addMatchedIssue(issueIds),
      ]),
      this.countRows(filter, personal),
    ]);
    const items = await this.withPersonalState(docs, userId);
    return PublicationPageFromResultSchema.parse({
      items,
      total,
      page: query.page,
      pageSize: CatalogService.PAGE_SIZE,
    });
  }

  /**
   * Os valores que os filtros oferecem: só os que existem nas Publications
   * não apagadas e, numa lista pessoal, só nas da lista de quem vê. Cada
   * coleção diz se quem vê a acompanha; na Lista de desejos, as
   * acompanhadas vêm primeiro.
   */
  async filterOptions(
    scope: CatalogScope,
    userId: ObjectId | null,
  ): Promise<FilterOptions> {
    let filter: Filter<Publication> = {};
    if (scope !== "catalog") {
      const viewer = CatalogService.signedIn(userId);
      const ids = await this.listItemsOf(scope).publicationIdsOf(viewer);
      filter = { _id: { $in: ids } };
    }
    const [publisherCollections, followed] = await Promise.all([
      this.deps.publications.distinct("publisherCollection", filter),
      this.followedCodes(userId),
    ]);
    return FilterOptionsFromValuesSchema.parse({
      publisherCollections,
      followed,
      followedFirst: scope === "wishlist",
    });
  }

  /** Os códigos das coleções que quem vê acompanha; do Visitor, nenhum. */
  private async followedCodes(userId: ObjectId | null): Promise<string[]> {
    if (userId === null) return [];
    return this.deps.followedCollections.codesFollowedBy(userId);
  }

  /**
   * A Publication para a página dela, com as capas que quem vê tem e quer
   * e se ele acompanha a coleção da editora dela, ou `null` se o id é
   * inválido, não existe ou foi apagada.
   */
  async getPublication(
    id: string,
    userId: ObjectId | null,
  ): Promise<PublicationDetail | null> {
    if (!RegexUtils.OBJECT_ID_HEX.test(id)) return null;
    const doc = await this.deps.publications.findById(new ObjectId(id));
    if (!doc) return null;
    const { collectionItems, wishlistItems, followedCollections } = this.deps;
    let owned: CollectionItem[] = [];
    let wishes: WishlistItem[] = [];
    let followed = false;
    const code = doc.publisherCollection?.code;
    if (userId !== null) {
      [owned, wishes, followed] = await Promise.all([
        collectionItems.activeOf(userId, doc._id),
        wishlistItems.activeOf(userId, doc._id),
        code !== undefined && followedCollections.isFollowing(userId, code),
      ]);
    }
    const wantedCovers: string[] = [];
    for (const wish of wishes) {
      if (wish.coverSku !== null) wantedCovers.push(wish.coverSku);
    }

    const onOrderCovers: string[] = [];
    for (const item of owned) {
      if (item.onOrder === true) onOrderCovers.push(item.coverSku);
    }

    return PublicationDetailFromDocumentSchema.parse({
      ...doc,
      ownedCovers: owned.map((item) => item.coverSku),
      onOrderCovers,
      wantedCovers,
      wantsAnyCover: wishes.some((wish) => wish.coverSku === null),
      followed,
    });
  }

  /**
   * Outras Publications da Publisher Collection desta, para a página dela:
   * a primeira, a anterior, a seguinte e a última, sem repetição e na ordem
   * do número. Só contam as com número inteiro; se esta não tem um, só a
   * primeira e a última. Sem Publisher Collection, ou com o id inválido,
   * inexistente ou apagado, nenhuma.
   */
  async collectionNeighbors(
    id: string,
    userId: ObjectId | null,
  ): Promise<PublicationSummary[]> {
    if (!RegexUtils.OBJECT_ID_HEX.test(id)) return [];
    const doc = await this.deps.publications.findById(new ObjectId(id));
    const code = doc?.publisherCollection?.code;
    if (!doc || !code) return [];

    const ascending: Sort = { "search.number": 1, _id: 1 };
    const descending: Sort = { "search.number": -1, _id: -1 };
    const pick = (number: Filter<Publication>, sort: Sort) =>
      this.deps.publications.find(
        {
          "publisherCollection.code": code,
          _id: { $ne: doc._id },
          "search.number": { $ne: null },
          ...number,
        },
        { sort, limit: 1 },
      );
    const current = doc.search.number;
    const picks = [pick({}, ascending), pick({}, descending)];
    if (current !== null) {
      picks.push(
        pick({ "search.number": { $lt: current } }, descending),
        pick({ "search.number": { $gt: current } }, ascending),
      );
    }

    const found = (await Promise.all(picks)).flat();
    const unique = [
      ...new Map(found.map((pub) => [pub._id.toHexString(), pub])).values(),
    ];
    unique.sort(
      (a, b) =>
        (a.search.number ?? 0) - (b.search.number ?? 0) ||
        a._id.toHexString().localeCompare(b._id.toHexString()),
    );
    const neighbors = await this.withPersonalState(unique, userId);
    return neighbors.map((pub) =>
      PublicationSummaryFromDocumentSchema.parse(pub),
    );
  }

  /**
   * As Publications com o estado das listas de quem vê (`owned`, `onOrder`
   * e `wanted`). Poucas consultas para a página inteira (no máximo
   * `PAGE_SIZE` ids), pelo índice único de cada lista; o resto é em
   * memória. Uma Publication está a caminho se quem vê a tem e nenhuma
   * capa dela chegou. Sem User, tudo falso, sem consulta.
   */
  private async withPersonalState<P extends Identified>(
    publications: P[],
    userId: ObjectId | null,
  ): Promise<WithPersonalState<P>[]> {
    if (userId === null) {
      return publications.map((pub) => ({
        ...pub,
        owned: false,
        onOrder: false,
        wanted: false,
      }));
    }
    const ids = publications.map((pub) => pub._id);
    const { collectionItems, wishlistItems } = this.deps;
    const [owned, arrived, wanted] = await Promise.all([
      collectionItems.publicationIdsAmong(userId, ids),
      collectionItems.arrivedPublicationIdsAmong(userId, ids),
      wishlistItems.publicationIdsAmong(userId, ids),
    ]);
    return publications.map((pub) => {
      const id = pub._id.toHexString();
      return {
        ...pub,
        owned: owned.has(id),
        onOrder: owned.has(id) && !arrived.has(id),
        wanted: wanted.has(id),
      };
    });
  }

  /**
   * A ordem escolhida, depois da relevância quando há texto. Numa lista
   * pessoal, o item desempata: duas capas da mesma Publication ficam
   * sempre na mesma ordem entre as páginas.
   */
  private static orderOf(query: CatalogQuery, ranked: boolean): Sort {
    let order: Record<string, 1 | -1> = CatalogService.SORTS[query.sort];
    if (ranked) order = { [CatalogService.RANK]: 1, ...order };
    if (query.scope !== "catalog") {
      order = { ...order, [`${CatalogService.LIST_ITEM}._id`]: -1 };
    }
    return order;
  }

  /**
   * Numa lista pessoal, junta a cada Publication os itens ativos de quem vê
   * e faz uma linha por item: as sem item saem, e duas capas da mesma
   * Publication são duas linhas (ADR 0006). Com `onOrder`, só os itens a
   * caminho: um item gravado antes do campo existir não tem `true` e fica
   * de fora. O `$lookup` usa o prefixo `(userId, publicationId)` do índice
   * único da lista. No Catalog, nada.
   */
  private static listItems(
    { scope, onOrder }: Pick<CatalogQuery, "scope" | "onOrder">,
    userId: ObjectId | null,
  ): Document[] {
    if (scope === "catalog" || userId === null) return [];
    const items: Document = { userId, deletedAt: null };
    if (onOrder) items.onOrder = true;
    return [
      {
        $lookup: {
          from: CatalogService.LIST_COLLECTIONS[scope],
          localField: "_id",
          foreignField: "publicationId",
          pipeline: [{ $match: items }],
          as: CatalogService.LIST_ITEM,
        },
      },
      { $unwind: `$${CatalogService.LIST_ITEM}` },
    ];
  }

  /**
   * "Próxima compra": guarda só os desejos que são a próxima compra de uma
   * Publisher Collection (ver `nextPurchaseItemIds`). Eles são escolhidos
   * sobre a Lista de desejos inteira, antes da busca e dos filtros, que só
   * decidem quais deles aparecem. Sem `nextPurchase`, nada.
   */
  private async nextPurchaseFilter(
    nextPurchase: true | undefined,
    userId: ObjectId | null,
  ): Promise<Document[]> {
    if (!nextPurchase || userId === null) return [];
    const ids = await this.nextPurchaseItemIds(userId);
    const field = `${CatalogService.LIST_ITEM}._id`;
    return [{ $match: { [field]: { $in: ids } } }];
  }

  /**
   * Os desejos que são a próxima compra: de cada Publisher Collection com
   * desejos, acompanhada ou não, o de menor `search.number`, um só por
   * coleção (o item desempata, quando a mesma Publication é desejada por
   * duas capas). Os sem coleção ou sem número ficam de fora. Parte dos
   * desejos de quem vê, pelo prefixo `userId` do índice único da Wishlist.
   */
  private async nextPurchaseItemIds(userId: ObjectId): Promise<ObjectId[]> {
    const wished = await this.deps.wishlistItems.publicationIdsOf(userId);
    if (wished.length === 0) return [];
    const item = CatalogService.LIST_ITEM;
    const found = await this.deps.publications.aggregate<{ itemId: ObjectId }>([
      {
        $match: {
          _id: { $in: wished },
          "publisherCollection.code": { $exists: true },
          "search.number": { $ne: null },
        },
      },
      ...CatalogService.listItems({ scope: "wishlist" }, userId),
      { $sort: { "search.number": 1, [`${item}._id`]: 1 } },
      {
        $group: {
          _id: "$publisherCollection.code",
          itemId: { $first: `$${item}._id` },
        },
      },
    ]);
    return found.map(({ itemId }) => itemId);
  }

  /**
   * "Tenho / Não tenho": junta a cada Publication um item ativo de quem vê
   * na Collection, se houver, e guarda as que têm (`true`) ou não têm
   * (`false`) um. O `$lookup` usa o prefixo `(userId, publicationId)` do
   * índice único da Collection. Sem `owned`, nada.
   */
  private static ownedFilter(
    owned: boolean | undefined,
    userId: ObjectId | null,
  ): Document[] {
    if (owned === undefined || userId === null) return [];
    const item = CatalogService.OWNED_ITEM;
    return [
      {
        $lookup: {
          from: CollectionItemRepository.COLLECTION,
          localField: "_id",
          foreignField: "publicationId",
          pipeline: [
            { $match: { userId, deletedAt: null } },
            { $limit: 1 },
            { $project: { _id: 1 } },
          ],
          as: item,
        },
      },
      { $match: { [`${item}.0`]: { $exists: owned } } },
      { $unset: item },
    ];
  }

  /**
   * O User de uma leitura pessoal (uma lista ou o filtro `owned`), ou
   * `unauthenticated` para o Visitor.
   */
  private static signedIn(userId: ObjectId | null): ObjectId {
    if (userId === null) {
      throw new UnauthorizedError(
        "unauthenticated",
        "A personal read needs a signed-in User",
      );
    }
    return userId;
  }

  /** O repositório dos itens de uma lista pessoal. */
  private listItemsOf(
    scope: PersonalScope,
  ): CollectionItemRepository | WishlistItemRepository {
    const { collectionItems, wishlistItems } = this.deps;
    if (scope === "collection") return collectionItems;
    return wishlistItems;
  }

  /**
   * Quantas linhas a busca tem: Publications no Catalog, itens numa lista
   * pessoal. `personal` são os estágios que filtram ou multiplicam as
   * linhas pelas listas de quem vê; sem eles, basta contar.
   */
  private async countRows(
    filter: Filter<Publication>,
    personal: Document[],
  ): Promise<number> {
    const { publications } = this.deps;
    if (personal.length === 0) return publications.count(filter);
    const [result] = await publications.aggregate<{ total: number }>([
      { $match: filter },
      ...personal,
      { $count: "total" },
    ]);
    return result?.total ?? 0;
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

  /**
   * Os filtros escolhidos, como um filtro de igualdade por campo; os não
   * escolhidos ficam de fora (o driver gravaria `undefined` como `null`).
   */
  private static chosenFilters(query: CatalogQuery): Filter<Publication> {
    const fields = {
      "publisherCollection.code": query.publisherCollection,
      isPreSale: query.preSale,
      pending: query.pending,
    };
    return Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    );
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
