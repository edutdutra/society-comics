import type { Db, ObjectId } from "mongodb";
import { closeDb, getDb } from "@/server/db/client";
import { createRepositories } from "@/server/repositories";
import { CatalogService } from "@/server/services/catalog/catalog-service";
import { CollectionService } from "@/server/services/collection/collection-service";
import { BackfillService } from "@/server/services/importer/backfill-service";
import type {
  ImporterDeps,
  ImporterService,
} from "@/server/services/importer/importer-service";
import { PaniniImporterService } from "@/server/services/importer/panini-importer-service";
import { UserService } from "@/server/services/user/user-service";
import { WishlistService } from "@/server/services/wishlist/wishlist-service";

export type Services = {
  /** Um importador por fonte; quem chama escolhe pelo `canHandle(url)`. */
  importers: ImporterService[];
  /** Leitura do Catalog para as páginas. */
  catalog: CatalogService;
  /** Completa pela fonte os campos que faltam numa Publication. */
  backfill: BackfillService;
  /** Os Users; até o login, só o dono. */
  users: UserService;
  /** A Collection de cada User. */
  collection: CollectionService;
  /** A Wishlist de cada User. */
  wishlist: WishlistService;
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
    collectionItems,
    wishlistItems,
  } = await createRepositories(db);
  const importerDeps: ImporterDeps = { series, issues, publications };
  const importers = IMPORTERS.map((Importer) => new Importer(importerDeps));
  const wishlist = new WishlistService({
    publications,
    wishlistItems,
    collectionItems,
  });
  return {
    importers,
    catalog: new CatalogService({
      series,
      issues,
      publications,
      collectionItems,
      wishlistItems,
    }),
    backfill: new BackfillService({ publications, importers }),
    users: new UserService({ users }),
    collection: new CollectionService({
      publications,
      collectionItems,
      wishlistItems,
      wishlist,
    }),
    wishlist,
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

/**
 * O id do User que está usando o app. Páginas e rotas passam o id para os
 * services.
 *
 * PROVISÓRIO até o login (issue #66): hoje é sempre o dono, criado na
 * primeira chamada; com o login, virá da sessão e esta função sai.
 *
 * Não fica guardado no processo: o Next carrega este módulo uma vez para as
 * páginas e outra para as rotas, e duas cópias do id podiam divergir (se o
 * dono fosse recriado, por exemplo). A busca é uma consulta indexada.
 */
export async function getCurrentUserId(): Promise<ObjectId> {
  const { users } = await getServices();
  return users.ownerId();
}

/** Libera a conexão usada por `getServices()` (processos curtos, como o CLI). */
export async function closeServices(): Promise<void> {
  services = undefined;
  await closeDb();
}
