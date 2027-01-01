import type { Db } from "mongodb";
import { closeDb, getDb } from "@/server/db/client";
import { createRepositories } from "@/server/repositories";
import { CatalogService } from "@/server/services/catalog/catalog-service";
import { CollectionService } from "@/server/services/collection/collection-service";
import { FollowService } from "@/server/services/follow/follow-service";
import { BackfillService } from "@/server/services/importer/backfill-service";
import type {
  ImporterDeps,
  ImporterService,
} from "@/server/services/importer/importer-service";
import { PaniniImporterService } from "@/server/services/importer/panini-importer-service";
import { SessionService } from "@/server/services/session/session-service";
import { UserService } from "@/server/services/user/user-service";
import { WishlistService } from "@/server/services/wishlist/wishlist-service";

export type Services = {
  /** Um importador por fonte; quem chama escolhe pelo `canHandle(url)`. */
  importers: ImporterService[];
  /** Leitura do Catalog para as páginas. */
  catalog: CatalogService;
  /** Completa pela fonte os campos que faltam numa Publication. */
  backfill: BackfillService;
  /** Os Users e o acesso ao app. */
  users: UserService;
  /** As sessões de quem entrou com Google. */
  sessions: SessionService;
  /** A Collection de cada User. */
  collection: CollectionService;
  /** A Wishlist de cada User. */
  wishlist: WishlistService;
  /** As coleções da editora que cada User acompanha. */
  follows: FollowService;
};

type ImporterClass = new (deps: ImporterDeps) => ImporterService;

/** As fontes de importação conhecidas. Uma fonte nova entra aqui. */
const IMPORTERS: ImporterClass[] = [PaniniImporterService];

/** Monta repositórios e services sobre um banco (os testes passam o Mongo em memória). */
export async function createServices(db: Db): Promise<Services> {
  const {
    series,
    issues,
    publications,
    users,
    sessions,
    collectionItems,
    wishlistItems,
    followedCollections,
  } = await createRepositories(db);
  const wishlist = new WishlistService({
    publications,
    wishlistItems,
    collectionItems,
  });
  const follows = new FollowService({
    followedCollections,
    publications,
    collectionItems,
    wishlistItems,
    wishlist,
  });
  const importerDeps: ImporterDeps = { series, issues, publications, follows };
  const importers = IMPORTERS.map((Importer) => new Importer(importerDeps));
  return {
    importers,
    catalog: new CatalogService({
      series,
      issues,
      publications,
      collectionItems,
      wishlistItems,
      followedCollections,
    }),
    backfill: new BackfillService({ publications, importers }),
    users: new UserService({ users, sessions }),
    sessions: new SessionService({ sessions, users }),
    collection: new CollectionService({
      publications,
      collectionItems,
      wishlistItems,
      wishlist,
      followedCollections,
    }),
    wishlist,
    follows,
  };
}

let services: Promise<Services> | undefined;

/** Os services do app, sobre a conexão com o banco configurada no `.env`. */
export function getServices(): Promise<Services> {
  if (!services) {
    const pending = getDb().then(createServices);
    services = pending;
    // uma falha não fica em cache: a próxima chamada tenta de novo
    pending.catch(() => {
      if (services === pending) services = undefined;
    });
  }
  return services;
}

/** Libera a conexão usada por `getServices()` (processos curtos, como o CLI). */
export async function closeServices(): Promise<void> {
  services = undefined;
  await closeDb();
}
