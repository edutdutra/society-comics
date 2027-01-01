import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import type { FollowedCollectionRepository } from "@/server/repositories/followed-collection-repository";
import { PersonalItemRepository } from "@/server/repositories/personal-item-repository";
import type { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";
import {
  type OnOrderChange,
  OnOrderChangeSchema,
} from "@/server/schemas/collection/on-order-change";
import type { SuggestFollow } from "@/server/schemas/follow/follow-collection";
import type { Publication } from "@/server/schemas/models/publication";
import {
  type PersonalListDeps,
  PersonalListService,
} from "@/server/services/personal-list/personal-list-service";
import type { WishlistService } from "@/server/services/wishlist/wishlist-service";

export type CollectionDeps = PersonalListDeps & {
  collectionItems: CollectionItemRepository;
  /** Para tirar os desejos que uma capa marcada atende. */
  wishlistItems: WishlistItemRepository;
  /** Para o desfazer devolver esses desejos, com as regras da Wishlist. */
  wishlist: Pick<WishlistService, "restore">;
  /** Para não sugerir acompanhar uma coleção que o User já acompanha. */
  followedCollections: FollowedCollectionRepository;
};

/**
 * A Collection de um User (ver GLOSSARY.md): marcar e tirar as capas que
 * ele tem. Cada capa é um item; toda escrita devolve o que mudou.
 */
export class CollectionService extends PersonalListService<CollectionDeps> {
  /**
   * Marca a capa da Publication (o SKU da principal ou de uma Variant; com
   * `null`, a principal) como do usuário: cada capa é um item. Uma capa que
   * não é da Publication dá `cover_not_found`. Marcar de novo não muda
   * nada; uma capa tirada volta com `addedAt` novo. Com `onOrder`, ou numa
   * Publication em pré-venda, que ainda não pode ter chegado, o item entra
   * a caminho (On Order). Tira os desejos que a
   * capa atende, o dela e o "qualquer capa" da Publication, e os devolve
   * em `removedWishes`; o desejo por outra capa continua. Uma capa marcada
   * agora pode trazer a sugestão de acompanhar a coleção (ver
   * `suggestFollow`).
   */
  async add(
    userId: ObjectId,
    publicationId: string,
    coverSku: string | null = null,
    onOrder = false,
  ): Promise<CollectionChange> {
    const publication = await this.findPublication(publicationId);
    const cover = coverSku ?? publication.source.sku;
    CollectionService.checkCover(publication, cover);
    const { item, marked } = await this.deps.collectionItems.mark(
      { userId, publicationId: publication._id, coverSku: cover },
      this.now(),
      { onOrder: onOrder || publication.isPreSale },
    );
    const added = [];
    let suggestFollow: SuggestFollow | undefined;
    if (marked) {
      added.push(item._id.toHexString());
      suggestFollow = await this.suggestFollow(userId, publication);
    }
    const removedWishes = await this.removeFulfilledWishes(item);
    return CollectionChangeSchema.parse({
      added,
      removed: [],
      removedWishes,
      suggestFollow,
    });
  }

  /**
   * A coleção da editora que a marcação sugere acompanhar: só quando a
   * Publication tem número nela, o User não a acompanha e tem itens ativos
   * de pelo menos duas Publications dela (contando a recém-marcada).
   */
  private async suggestFollow(
    userId: ObjectId,
    publication: Publication,
  ): Promise<SuggestFollow | undefined> {
    const collection = publication.publisherCollection;
    if (!collection || publication.search.number === null) return undefined;
    const { code, name } = collection;
    const { followedCollections, publications, collectionItems } = this.deps;
    if (await followedCollections.isFollowing(userId, code)) return undefined;
    const members = await publications.find(
      { "publisherCollection.code": code },
      { projection: { _id: 1 } },
    );
    const owned = await collectionItems.publicationIdsAmong(
      userId,
      members.map((pub) => pub._id),
    );
    if (owned.size < 2) return undefined;
    return { code, name };
  }

  /** Tira os desejos ativos que a capa atende: o dela e o "qualquer capa". */
  private async removeFulfilledWishes(cover: {
    userId: ObjectId;
    publicationId: ObjectId;
    coverSku: string;
  }): Promise<string[]> {
    const { wishlistItems } = this.deps;
    const wishes = await wishlistItems.activeOf(
      cover.userId,
      cover.publicationId,
    );
    const removed: string[] = [];
    for (const wish of wishes) {
      if (wish.coverSku !== null && wish.coverSku !== cover.coverSku) continue;
      await wishlistItems.softDelete(wish._id);
      removed.push(wish._id.toHexString());
    }
    return removed;
  }

  /**
   * Tira da Collection a capa dada ou, sem ela, todas as capas que o
   * usuário tem da Publication. Não confere a Publication: tirar o que não
   * existe não muda nada.
   */
  async remove(
    userId: ObjectId,
    publicationId: string,
    coverSku?: string,
  ): Promise<CollectionChange> {
    const removed: string[] = [];
    if (RegexUtils.OBJECT_ID_HEX.test(publicationId)) {
      const items = await this.deps.collectionItems.activeOf(
        userId,
        new ObjectId(publicationId),
        coverSku,
      );
      for (const item of items) {
        await this.deps.collectionItems.softDelete(item._id);
        removed.push(item._id.toHexString());
      }
    }
    return CollectionChangeSchema.parse({
      added: [],
      removed,
      removedWishes: [],
    });
  }

  /**
   * Troca o estado da capa que o usuário tem: a caminho (On Order) ou
   * "Tenho" (`false`, o "Chegou"). Não mexe no `addedAt`: a ordem
   * "adicionadas por último" continua a mesma. Devolve o estado anterior, e
   * repetir a troca com ele a desfaz. Uma capa que não está ativa (saiu em
   * outro aparelho) não muda e devolve `previous: null`. Uma troca que
   * mudou o estado pode trazer a sugestão de acompanhar a coleção (ver
   * `suggestFollow`).
   */
  async setOnOrder(
    userId: ObjectId,
    publicationId: string,
    coverSku: string,
    onOrder: boolean,
  ): Promise<OnOrderChange> {
    const { collectionItems, publications } = this.deps;
    let previous: boolean | null = null;
    let suggestFollow: SuggestFollow | undefined;
    if (RegexUtils.OBJECT_ID_HEX.test(publicationId)) {
      const id = new ObjectId(publicationId);
      previous = await collectionItems.setOnOrder(
        { userId, publicationId: id, coverSku },
        onOrder,
      );
      // só sugere quando a troca mudou o estado
      if (previous !== null && previous !== onOrder) {
        const publication = await publications.findById(id);
        if (publication) {
          suggestFollow = await this.suggestFollow(userId, publication);
        }
      }
    }
    return OnOrderChangeSchema.parse({ previous, suggestFollow });
  }

  /**
   * Desfaz uma escrita pela mudança que ela devolveu: tira os itens que
   * entraram, devolve os que saíram, com o `addedAt` que tinham, e devolve
   * os desejos que a escrita tinha atendido (o desfazer do "comprei"), se
   * as regras da Wishlist deixam. Uma capa devolvida tira os desejos que
   * ela atende, como no `add`. Ignora ids inválidos, de outro usuário ou já
   * desfeitos, e devolve a mudança que fez; os desejos que voltaram não
   * entram nela, porque `CollectionChange` só conta os que saíram.
   */
  async undo(
    userId: ObjectId,
    change: CollectionChange,
  ): Promise<CollectionChange> {
    const { collectionItems } = this.deps;
    const removed: string[] = [];
    for (const id of PersonalItemRepository.validIds(change.added)) {
      const item = await collectionItems.removeOwn(userId, id);
      if (item) removed.push(item._id.toHexString());
    }
    const added: string[] = [];
    const removedWishes: string[] = [];
    for (const id of PersonalItemRepository.validIds(change.removed)) {
      const item = await collectionItems.restoreOwn(userId, id);
      if (!item) continue;
      added.push(item._id.toHexString());
      removedWishes.push(...(await this.removeFulfilledWishes(item)));
    }
    // por último: o item do "comprei" já saiu, e o desejo pode voltar
    await this.deps.wishlist.restore(userId, change.removedWishes);
    return CollectionChangeSchema.parse({ added, removed, removedWishes });
  }
}
