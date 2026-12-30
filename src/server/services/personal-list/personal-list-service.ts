import { ObjectId } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { NotFoundError } from "@/server/errors";
import type { PublicationRepository } from "@/server/repositories/publication-repository";
import type { Publication } from "@/server/schemas/models/publication";

/** O que todo service de lista pessoal recebe. */
export type PersonalListDeps = {
  publications: PublicationRepository;
  /** Relógio injetável para os testes. */
  now?: () => Date;
};

/**
 * A base dos services das listas pessoais (Collection e Wishlist): os dois
 * marcam capas de uma Publication, então acham a Publication, conferem a
 * capa e leem o relógio do mesmo jeito.
 */
export abstract class PersonalListService<D extends PersonalListDeps> {
  constructor(protected readonly deps: D) {}

  /** A Publication, ou `publication_not_found` se o id é inválido, não existe ou foi apagada. */
  protected async findPublication(publicationId: string): Promise<Publication> {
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

  /**
   * Confere que o SKU é de uma capa da Publication, a principal ou uma
   * Variant; senão, `cover_not_found`.
   */
  protected static checkCover(publication: Publication, coverSku: string) {
    const skus = [
      publication.source.sku,
      ...publication.variants.map((v) => v.sku),
    ];
    if (skus.includes(coverSku)) return;
    const publicationId = publication._id.toHexString();
    throw new NotFoundError(
      "cover_not_found",
      `Cover ${coverSku} is not a cover of publication ${publicationId}`,
      { context: { publicationId, coverSku } },
    );
  }

  protected now(): Date {
    return this.deps.now?.() ?? new Date();
  }
}
