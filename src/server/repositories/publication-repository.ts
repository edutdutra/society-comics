import type { Db, ObjectId } from "mongodb";
import { validate } from "@/server/errors";
import { BaseRepository } from "@/server/repositories/base-repository";
import {
  type Publication,
  PublicationSchema,
  type Variant,
  VariantSchema,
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
   * As Publications desta fonte com os códigos-base informados, apagadas
   * incluídas: a importação não traz de volta o que alguém apagou.
   */
  async findByCodes(source: string, codes: string[]): Promise<Publication[]> {
    if (codes.length === 0) return [];
    return this.find(
      { "source.name": source, "source.code": { $in: codes } },
      { withDeleted: true },
    );
  }

  /**
   * Acrescenta a Variant ao fim de `variants` numa única escrita, só se a
   * Publication existe, não foi apagada e ainda não tem esse SKU (nem como
   * `source.sku`). Duas escritas ao mesmo tempo não a repetem. Devolve se
   * acrescentou.
   */
  async addVariant(id: ObjectId, variant: Variant): Promise<boolean> {
    const valid = validate(VariantSchema, variant);
    const result = await this.collection.updateOne(
      {
        _id: id,
        deletedAt: null,
        "source.sku": { $ne: valid.sku },
        "variants.sku": { $ne: valid.sku },
      },
      { $push: { variants: valid }, $set: { updatedAt: new Date() } },
    );
    return result.modifiedCount === 1;
  }
}
