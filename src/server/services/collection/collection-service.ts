import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { NotFoundError } from "@/server/errors";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import { PersonalItemRepository } from "@/server/repositories/personal-item-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";
import type { Publication } from "@/server/schemas/models/publication";

export type CollectionDeps = {
  publications: PublicationRepository;
  collectionItems: CollectionItemRepository;
  /** Para tirar os desejos que uma capa marcada atende. */
  wishlistItems: WishlistItemRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/**
 * A Collection de um User (ver GLOSSARY.md): marcar e tirar as capas que
 * ele tem. Cada capa é um item; toda escrita devolve o que mudou.
 */
export class CollectionService {
  constructor(private readonly deps: CollectionDeps) {}

  /**
   * Marca a capa da Publication (o SKU da principal ou de uma Variant; com
   * `null`, a principal) como do usuário: cada capa é um item. Uma capa que
   * não é da Publication dá `cover_not_found`. Marcar de novo não muda
   * nada; uma capa tirada volta com `addedAt` novo. Tira os desejos que a
   * capa atende, o dela e o "qualquer capa" da Publication, e os devolve
   * em `removedWishes`; o desejo por outra capa continua.
   */
  async add(
    userId: ObjectId,
    publicationId: string,
    coverSku: string | null = null,
  ): Promise<CollectionChange> {
    const publication = await this.findPublication(publicationId);
    const cover = CollectionService.coverOf(publication, coverSku);
    const { item, marked } = await this.deps.collectionItems.mark(
      { userId, publicationId: publication._id, coverSku: cover },
      this.now(),
    );
    const added = [];
    if (marked) added.push(item._id.toHexString());
    const removedWishes = await this.removeFulfilledWishes(item);
    return CollectionChangeSchema.parse({
      added,
      removed: [],
      removedWishes,
    });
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
   * Desfaz uma escrita pela mudança que ela devolveu: tira os itens que
   * entraram e devolve os que saíram, com o `addedAt` que tinham. Uma capa
   * devolvida tira os desejos que ela atende, como no `add`. Ignora ids
   * inválidos, de outro usuário ou já desfeitos, e devolve a mudança que
   * fez. Os desejos de `removedWishes` ainda não voltam.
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
    return CollectionChangeSchema.parse({ added, removed, removedWishes });
  }

  /**
   * O SKU da capa: o dado, se é da principal ou de uma Variant da
   * Publication; com `null`, o da principal. Senão, `cover_not_found`.
   */
  private static coverOf(
    publication: Publication,
    coverSku: string | null,
  ): string {
    if (coverSku === null) return publication.source.sku;
    const skus = [
      publication.source.sku,
      ...publication.variants.map((v) => v.sku),
    ];
    if (skus.includes(coverSku)) return coverSku;
    throw new NotFoundError(
      "cover_not_found",
      `Cover ${coverSku} is not a cover of publication ${publication._id.toHexString()}`,
      { context: { publicationId: publication._id.toHexString(), coverSku } },
    );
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
