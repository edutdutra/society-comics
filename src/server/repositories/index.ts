import type { Db } from "mongodb";
import { IssueRepository } from "@/server/repositories/issue-repository";
import { PublicationRepository } from "@/server/repositories/publication-repository";
import { SeriesRepository } from "@/server/repositories/series-repository";

export type Repositories = {
  series: SeriesRepository;
  issues: IssueRepository;
  publications: PublicationRepository;
};

/** Monta os repositórios e garante os índices das coleções. */
export async function createRepositories(db: Db): Promise<Repositories> {
  const repositories: Repositories = {
    series: new SeriesRepository(db),
    issues: new IssueRepository(db),
    publications: new PublicationRepository(db),
  };
  await Promise.all(
    Object.values(repositories).map((repository) => repository.ensureIndexes()),
  );
  return repositories;
}
