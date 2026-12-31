import type { Db } from "mongodb";
import { CollectionItemRepository } from "@/server/repositories/collection-item-repository";
import { FollowedCollectionRepository } from "@/server/repositories/followed-collection-repository";
import { IssueRepository } from "@/server/repositories/issue-repository";
import { PublicationRepository } from "@/server/repositories/publication-repository";
import { SeriesRepository } from "@/server/repositories/series-repository";
import { SessionRepository } from "@/server/repositories/session-repository";
import { UserRepository } from "@/server/repositories/user-repository";
import { WishlistItemRepository } from "@/server/repositories/wishlist-item-repository";

export type Repositories = {
  series: SeriesRepository;
  issues: IssueRepository;
  publications: PublicationRepository;
  users: UserRepository;
  sessions: SessionRepository;
  collectionItems: CollectionItemRepository;
  wishlistItems: WishlistItemRepository;
  followedCollections: FollowedCollectionRepository;
};

/** Monta os repositórios e garante os índices das coleções. */
export async function createRepositories(db: Db): Promise<Repositories> {
  const repositories: Repositories = {
    series: new SeriesRepository(db),
    issues: new IssueRepository(db),
    publications: new PublicationRepository(db),
    users: new UserRepository(db),
    sessions: new SessionRepository(db),
    collectionItems: new CollectionItemRepository(db),
    wishlistItems: new WishlistItemRepository(db),
    followedCollections: new FollowedCollectionRepository(db),
  };
  await Promise.all(
    Object.values(repositories).map((repository) => repository.ensureIndexes()),
  );
  return repositories;
}
