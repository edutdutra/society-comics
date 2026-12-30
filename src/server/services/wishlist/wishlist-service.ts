import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { ConflictError, NotFoundError } from "@/server/errors";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import { PersonalItemRepository } from "@/server/repositories/personal-item-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import type { Publication } from "@/server/schemas/models/publication";
import type { WishlistItem } from "@/server/schemas/models/wishlist-item";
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

  /**
   * Desfaz uma escrita pela mudança que ela devolveu: tira os desejos que
   * entraram e devolve os que saíram, com o `addedAt` que tinham. Não
   * devolve um desejo que fere as regras da Wishlist (ver `canRestore`).
   * Ignora ids inválidos, de outro usuário ou já desfeitos, e devolve a
   * mudança que fez.
   */
  async undo(
    userId: ObjectId,
    change: WishlistChange,
  ): Promise<WishlistChange> {
    const { wishlistItems } = this.deps;
    // tira antes de devolver: desfazer um "qualquer capa" tira ele e só
    // então devolve as capas específicas que ele tinha trocado
    const removed: string[] = [];
    for (const id of PersonalItemRepository.validIds(change.added)) {
      const wish = await wishlistItems.removeOwn(userId, id);
      if (wish) removed.push(wish._id.toHexString());
    }
    const added = await this.restore(userId, change.removed);
    return WishlistChangeSchema.parse({ added, removed });
  }

  /**
   * Devolve os desejos tirados do usuário, com o `addedAt` que tinham, e
   * só os que não ferem as regras da Wishlist (ver `canRestore`): é o
   * desfazer da Wishlist e também o da Collection, para os desejos que uma
   * capa marcada tinha atendido. Ignora ids inválidos, de outro usuário ou
   * de desejos ativos, e devolve os que voltaram.
   */
  async restore(userId: ObjectId, ids: string[]): Promise<string[]> {
    const { wishlistItems } = this.deps;
    const restored: string[] = [];
    for (const id of PersonalItemRepository.validIds(ids)) {
      const filter = { _id: id, userId };
      const wish = await wishlistItems.findOne(filter, { withDeleted: true });
      if (!wish || !(await this.canRestore(wish))) continue;
      const item = await wishlistItems.restoreOwn(userId, id);
      if (item) restored.push(item._id.toHexString());
    }
    return restored;
  }

  /**
   * Se o desejo pode voltar sem ferir as regras: o usuário não tem a capa
   * (nem, no "qualquer capa", capa nenhuma da Publication), e ele não
   * passaria a conviver com o "qualquer capa" e capas específicas juntos.
   * A conferência e a restauração não são atômicas: duas abas escrevendo ao
   * mesmo tempo poderiam furar a regra, o que a spec 0003 aceita com um
   * usuário só.
   */
  private async canRestore(wish: WishlistItem): Promise<boolean> {
    const { collectionItems, wishlistItems } = this.deps;
    const { userId, publicationId, coverSku } = wish;
    const owned = await collectionItems.activeOf(userId, publicationId);
    const active = await wishlistItems.activeOf(userId, publicationId);
    if (coverSku === null) return owned.length === 0 && active.length === 0;
    const ownsCover = owned.some((item) => item.coverSku === coverSku);
    const wantsAny = active.some((item) => item.coverSku === null);
    return !ownsCover && !wantsAny;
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
