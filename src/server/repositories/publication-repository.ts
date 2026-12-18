import type { Db } from "mongodb";
import { BaseRepository } from "@/server/repositories/base-repository";
import {
  type Publication,
  PublicationSchema,
} from "@/server/schemas/models/publication";

export class PublicationRepository extends BaseRepository<Publication> {
  constructor(db: Db) {
    super(db, "publications", PublicationSchema);
  }

  async ensureIndexes() {
    // Não é índice de busca: é a trava que impede duas Publications com o
    // mesmo código-base quando duas importações gravam ao mesmo tempo.
    await this.collection.createIndexes([
      { key: { "source.name": 1, "source.code": 1 }, unique: true },
    ]);
  }

  /**
   * Dos códigos-base informados, os que já estão no Catalog para esta
   * fonte. Conta também as Publications apagadas: a importação não traz de
   * volta o que alguém apagou.
   */
  async findExistingCodes(
    source: string,
    codes: string[],
  ): Promise<Set<string>> {
    if (codes.length === 0) return new Set();
    const docs = await this.find(
      { "source.name": source, "source.code": { $in: codes } },
      { withDeleted: true },
    );
    return new Set(docs.map((doc) => doc.source.code));
  }
}
