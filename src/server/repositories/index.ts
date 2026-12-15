import type { Db } from "mongodb";
import { PublicationRepository } from "@/server/repositories/publication-repository";

export type Repositories = {
  publications: PublicationRepository;
};

/** Monta os repositórios e garante os índices das coleções. */
export async function createRepositories(db: Db): Promise<Repositories> {
  const repositories: Repositories = {
    publications: new PublicationRepository(db),
  };
  await Promise.all(
    Object.values(repositories).map((repository) => repository.ensureIndexes()),
  );
  return repositories;
}
