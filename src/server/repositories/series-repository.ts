import type { Db } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { BaseRepository } from "@/server/repositories/base-repository";
import { type Series, SeriesSchema } from "@/server/schemas/models/series";

export class SeriesRepository extends BaseRepository<Series> {
  constructor(db: Db) {
    super(db, "series", SeriesSchema);
  }

  async ensureIndexes() {
    await this.collection.createIndexes([
      // a chave identifica a Series: duas importações não criam a mesma duas vezes
      { key: { key: 1 }, unique: true },
      // multikey, para `findByKeysOrAliases`; não único, porque um índice único
      // trataria todos os arrays vazios como o mesmo valor
      { key: { aliases: 1 } },
    ]);
  }

  /** As Series cuja chave, ou alguma Series Alias, está em `keys`. */
  async findByKeysOrAliases(keys: string[]): Promise<Series[]> {
    if (keys.length === 0) return [];
    return this.find({
      $or: [{ key: { $in: keys } }, { aliases: { $in: keys } }],
    });
  }

  /**
   * As Series cuja chave, ou alguma Series Alias, começa com `prefix`.
   * Ancorada no começo, a regex usa os índices de `key` e `aliases`.
   */
  async findByKeyPrefix(prefix: string): Promise<Series[]> {
    const regex = `^${RegexUtils.escape(prefix)}`;
    return this.find({
      $or: [{ key: { $regex: regex } }, { aliases: { $regex: regex } }],
    });
  }
}
