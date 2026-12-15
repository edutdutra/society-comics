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
    // mesmo SKU quando duas importações gravam ao mesmo tempo.
    await this.collection.createIndexes([
      { key: { "source.name": 1, "source.sku": 1 }, unique: true },
    ]);
  }

  /**
   * Dos `skus` informados, os que já estão no Catalog para esta fonte.
   * Conta também as Publications apagadas: a importação não traz de volta
   * o que alguém apagou.
   */
  async findExistingSkus(source: string, skus: string[]): Promise<Set<string>> {
    if (skus.length === 0) return new Set();
    const docs = await this.collection
      .find(
        { "source.name": source, "source.sku": { $in: skus } },
        { projection: { "source.sku": 1 } },
      )
      .toArray();
    return new Set(docs.map((doc) => doc.source.sku));
  }
}
