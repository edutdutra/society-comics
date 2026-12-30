import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { ConflictError, NotFoundError } from "@/server/errors";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import type { Publication } from "@/server/schemas/models/publication";
import {
  type WishlistChange,
  WishlistChangeSchema,
} from "@/server/schemas/wishlist/wishlist-change";

export type WishlistDeps = {
  publications: PublicationRepository;
  wishlistItems: WishlistItemRepository;
  collectionItems: CollectionItemRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/**
 * A Wishlist de um User (ver GLOSSARY.md): querer e deixar de querer
 * capas. Numa Publication, os desejos são um "qualquer capa" ou capas
 * específicas, nunca os dois; e não se quer o que já se tem. Toda escrita
 * devolve o que mudou.
 */
export class WishlistService {
  constructor(private readonly deps: WishlistDeps) {}

  /**
   * Quer qualquer capa da Publication. O "qualquer capa" troca os desejos
   * por capas específicas, que vão em `removed`; repetir não muda nada.
   * Se o usuário já tem alguma capa dela: `wish_cover_owned`.
   */
  async add(userId: ObjectId, publicationId: string): Promise<WishlistChange> {
    const publication = await this.findPublication(publicationId);
    const { collectionItems, wishlistItems } = this.deps;
    const owned = await collectionItems.activeOf(userId, publication._id);
    if (owned.length > 0) {
      throw new ConflictError(
        "wish_cover_owned",
        `User already owns a cover of publication ${publicationId}`,
        { context: { publicationId } },
      );
    }

    // o "qualquer capa" entra antes de os específicos saírem: se a
    // marcação falha, os desejos continuam como estavam
    const { item, marked } = await wishlistItems.mark(
      { userId, publicationId: publication._id, coverSku: null },
      this.now(),
    );
    const added: string[] = [];
    if (marked) added.push(item._id.toHexString());
    const removed: string[] = [];
    const current = await wishlistItems.activeOf(userId, publication._id);
    for (const wish of current) {
      if (wish.coverSku === null) continue;
      await wishlistItems.softDelete(wish._id);
      removed.push(wish._id.toHexString());
    }
    return WishlistChangeSchema.parse({ added, removed });
  }

  /**
   * Tira da Wishlist todos os desejos do usuário na Publication, inclusive
   * o "qualquer capa". Não confere a Publication: tirar o que não existe
   * não muda nada.
   */
  async remove(
    userId: ObjectId,
    publicationId: string,
  ): Promise<WishlistChange> {
    const removed: string[] = [];
    if (RegexUtils.OBJECT_ID_HEX.test(publicationId)) {
      const wishes = await this.deps.wishlistItems.activeOf(
        userId,
        new ObjectId(publicationId),
      );
      for (const wish of wishes) {
        await this.deps.wishlistItems.softDelete(wish._id);
        removed.push(wish._id.toHexString());
      }
    }
    return WishlistChangeSchema.parse({ added: [], removed });
  }

  /** A Publication, ou `publication_not_found` se o id é inválido, não existe ou foi apagada. */
  private async findPublication(publicationId: string): Promise<Publication> {
    let publication = null;
    if (RegexUtils.OBJECT_ID_HEX.test(publicationId)) {
      publication = await this.deps.publications.findById(
        new ObjectId(publicationId),
      );
    }
    if (!publication) {
      throw new NotFoundError(
        "publication_not_found",
        `Publication ${publicationId} not found`,
        { context: { publicationId } },
      );
    }
    return publication;
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}
