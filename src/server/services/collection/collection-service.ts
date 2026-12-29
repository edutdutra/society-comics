import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { NotFoundError } from "@/server/errors";
import type { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import {
  type CollectionChange,
  CollectionChangeSchema,
} from "@/server/schemas/collection/collection-change";
import type { Publication } from "@/server/schemas/models/publication";

export type CollectionDeps = {
  publications: PublicationRepository;
  collectionItems: CollectionItemRepository;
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
   * Marca a capa principal da Publication como do usuário. Marcar de novo
   * não muda nada; uma capa tirada volta com `addedAt` novo.
   */
  async add(
    userId: ObjectId,
    publicationId: string,
  ): Promise<CollectionChange> {
    const publication = await this.findPublication(publicationId);
    const { item, marked } = await this.deps.collectionItems.mark(
      {
        userId,
        publicationId: publication._id,
        coverSku: publication.source.sku,
      },
      this.now(),
    );
    const added = [];
    if (marked) added.push(item._id.toHexString());
    return CollectionChangeSchema.parse({
      added,
      removed: [],
      removedWishes: [],
    });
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
