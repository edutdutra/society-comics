import type { ObjectId } from "mongodb";
import { AppError, NotFoundError, ValidationError } from "@/server/errors";
import { createLogger } from "@/server/log";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import type { FollowedCollectionRepository } from "@/server/repositories/followed-collection-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import {
  type FollowResult,
  FollowResultSchema,
  type FollowScope,
  type UnfollowResult,
  UnfollowResultSchema,
} from "@/server/schemas/follow/follow-collection";
import type { Publication } from "@/server/schemas/models/publication";
import type { WishlistService } from "@/server/services/wishlist/wishlist-service";

const log = createLogger("follows");

export type FollowDeps = {
  followedCollections: FollowedCollectionRepository;
  publications: PublicationRepository;
  collectionItems: CollectionItemRepository;
  wishlistItems: WishlistItemRepository;
  /** Cria os desejos com as regras da Wishlist. */
  wishlist: WishlistService;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/** O que `follow` lê de cada Publication da coleção. */
type CollectionMember = Pick<
  Publication,
  "_id" | "publisherCollection" | "search"
>;

/**
 * As Followed Collections de cada User (ver GLOSSARY.md): acompanhar uma
 * Publisher Collection põe os números dela na Wishlist, como desejos
 * comuns de qualquer capa, e deixar de acompanhar não mexe neles.
 */
export class FollowService {
  /** Os erros de um desejo que deixa de fazer sentido entre a leitura e a escrita. */
  private static readonly SKIPPED_WISH_ERRORS = new Set([
    // a pessoa marcou a Publication em outra aba
    "wish_cover_owned",
    // a Publication saiu do Catalog
    "publication_not_found",
  ]);

  constructor(private readonly deps: FollowDeps) {}

  /**
   * Passa a acompanhar a coleção e deseja, por qualquer capa, as
   * Publications dela que a pessoa não tem (nem a caminho) e não deseja
   * por capa nenhuma. Com `"next"`, só as de número maior que o maior que
   * ela tem; sem nenhuma, vale como `"all"`.
   *
   * Uma coleção que nenhuma Publication do Catalog tem dá
   * `publisher_collection_not_found`; `"next"` numa coleção sem nenhum
   * número, `validation_failed`. Acompanhar de novo o que já acompanha não
   * muda nada.
   *
   * A coleção fica acompanhada antes de os desejos entrarem, e as
   * Publications dela são lidas de novo depois disso: uma importada no meio
   * do caminho entra pelo importador ou por aqui. Se um desejo falha, a
   * coleção deixa de ser acompanhada, e acompanhar de novo termina o
   * trabalho.
   */
  async follow(
    userId: ObjectId,
    code: string,
    scope: FollowScope,
  ): Promise<FollowResult> {
    const { followedCollections } = this.deps;
    const members = await this.membersOf(code);
    const name = members[0]?.publisherCollection?.name;
    if (!name) {
      throw new NotFoundError(
        "publisher_collection_not_found",
        `No publication belongs to publisher collection ${code}`,
        { context: { code } },
      );
    }
    const numbered = members.some((pub) => pub.search.number !== null);
    if (scope === "next" && !numbered) {
      throw new ValidationError(
        `Publisher collection ${code} has no numbers to follow from`,
        { scope: "a collection without numbers only accepts all" },
      );
    }
    if (!(await followedCollections.follow(userId, code, name, this.now()))) {
      return FollowResultSchema.parse({ wishesAdded: 0 });
    }

    let wishesAdded = 0;
    try {
      const current = await this.membersOf(code);
      for (const pub of await this.missing(userId, current, scope)) {
        wishesAdded += await this.wish(userId, pub._id);
      }
    } catch (error) {
      await followedCollections.unfollow(userId, code);
      throw error;
    }
    return FollowResultSchema.parse({ wishesAdded });
  }

  /** As Publications do Catalog na coleção, só com o que `follow` lê. */
  private membersOf(code: string): Promise<CollectionMember[]> {
    return this.deps.publications.find(
      { "publisherCollection.code": code },
      { projection: { _id: 1, publisherCollection: 1, search: 1 } },
    );
  }

  /** Deixa de acompanhar a coleção. Os desejos ficam; não acompanhar já é o resultado. */
  async unfollow(userId: ObjectId, code: string): Promise<UnfollowResult> {
    await this.deps.followedCollections.unfollow(userId, code);
    return UnfollowResultSchema.parse({ ok: true });
  }

  /** Se o User acompanha alguma coleção. */
  async followsAny(userId: ObjectId): Promise<boolean> {
    return (
      (await this.deps.followedCollections.codesFollowedBy(userId)).length > 0
    );
  }

  /** Se o User acompanha a coleção. */
  isFollowing(userId: ObjectId, code: string): Promise<boolean> {
    return this.deps.followedCollections.isFollowing(userId, code);
  }

  /**
   * Deseja cada Publication nova, por qualquer capa, para cada User que
   * acompanha a coleção da editora dela: é o importador que chama, logo
   * depois de criá-las. As sem coleção não geram desejos. Uma Publication
   * nova não está na Collection de ninguém, então as regras da Wishlist
   * deixam; um desejo que deixou de fazer sentido (ver `wish`) não entra.
   * Um desejo que falha é logado e não impede os dos outros Users.
   * Só as novas geram desejos: um desejo tirado nunca volta sozinho.
   */
  async wishNewPublications(
    publications: Pick<Publication, "_id" | "publisherCollection">[],
  ): Promise<void> {
    const byCode = new Map<string, CollectionMember["_id"][]>();
    for (const pub of publications) {
      const code = pub.publisherCollection?.code;
      if (!code) continue;
      byCode.set(code, [...(byCode.get(code) ?? []), pub._id]);
    }
    const follows = await this.deps.followedCollections.followersOf([
      ...byCode.keys(),
    ]);
    for (const { userId, code } of follows) {
      for (const publicationId of byCode.get(code) ?? []) {
        try {
          await this.wish(userId, publicationId);
        } catch (error) {
          log.error(
            `falha ao desejar ${publicationId} para ${userId}, que acompanha ${code}`,
            error,
          );
        }
      }
    }
  }

  /**
   * As Publications da coleção que entram na Wishlist: as que a pessoa não
   * tem nem deseja e, com `"next"`, só as acima do maior número que tem.
   */
  private async missing(
    userId: ObjectId,
    members: CollectionMember[],
    scope: FollowScope,
  ): Promise<CollectionMember[]> {
    const { collectionItems, wishlistItems } = this.deps;
    const ids = members.map((pub) => pub._id);
    const [owned, wanted] = await Promise.all([
      collectionItems.publicationIdsAmong(userId, ids),
      wishlistItems.publicationIdsAmong(userId, ids),
    ]);
    const has = (pub: CollectionMember, set: Set<string>) =>
      set.has(pub._id.toHexString());
    const ownedNumbers: number[] = [];
    for (const pub of members) {
      if (has(pub, owned) && pub.search.number !== null) {
        ownedNumbers.push(pub.search.number);
      }
    }
    let after: number | null = null;
    if (scope === "next" && ownedNumbers.length > 0) {
      after = Math.max(...ownedNumbers);
    }
    return members.filter((pub) => {
      if (has(pub, owned) || has(pub, wanted)) return false;
      if (after === null) return true;
      return pub.search.number !== null && pub.search.number > after;
    });
  }

  /**
   * Deseja qualquer capa da Publication pela Wishlist, e devolve quantos
   * desejos entraram. Um desejo que deixou de fazer sentido desde a
   * leitura (ver `SKIPPED_WISH_ERRORS`) não entra, sem erro.
   */
  private async wish(
    userId: ObjectId,
    publicationId: ObjectId,
  ): Promise<number> {
    try {
      const change = await this.deps.wishlist.add(
        userId,
        publicationId.toHexString(),
      );
      return change.added.length;
    } catch (error) {
      const skipped =
        error instanceof AppError &&
        FollowService.SKIPPED_WISH_ERRORS.has(error.code);
      if (skipped) return 0;
      throw error;
    }
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}
