import type { Db } from "mongodb";
import { BaseRepository } from "@/server/repositories/base-repository";
import { type Issue, IssueSchema } from "@/server/schemas/models/issue";

export class IssueRepository extends BaseRepository<Issue> {
  constructor(db: Db) {
    super(db, "issues", IssueSchema);
  }

  async ensureIndexes() {
    // uma Issue por número em cada Series, e uma só sem número
    await this.collection.createIndexes([
      { key: { "series._id": 1, number: 1 }, unique: true },
    ]);
  }
}
