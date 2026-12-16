import type { Db } from "mongodb";
import { BaseRepository } from "@/server/repositories/base-repository";
import { type Series, SeriesSchema } from "@/server/schemas/models/series";

export class SeriesRepository extends BaseRepository<Series> {
  constructor(db: Db) {
    super(db, "series", SeriesSchema);
  }

  async ensureIndexes() {
    // a chave identifica a Series: duas importações não criam a mesma duas vezes
    await this.collection.createIndexes([{ key: { key: 1 }, unique: true }]);
  }

  /** As Series com alguma das `keys`. */
  async findByKeys(keys: string[]): Promise<Series[]> {
    if (keys.length === 0) return [];
    return this.find({ key: { $in: keys } });
  }
}
