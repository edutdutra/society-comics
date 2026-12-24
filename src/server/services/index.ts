import type { Db } from "mongodb";
import { closeDb, getDb } from "@/server/db/client";
import { createRepositories } from "@/server/repositories";
import { CatalogService } from "@/server/services/catalog/catalog-service";
import { BackfillService } from "@/server/services/importer/backfill-service";
import type {
  ImporterDeps,
  ImporterService,
} from "@/server/services/importer/importer-service";
import { PaniniImporterService } from "@/server/services/importer/panini-importer-service";

export type Services = {
  /** Um importador por fonte; quem chama escolhe pelo `canHandle(url)`. */
  importers: ImporterService[];
  /** Leitura do Catalog para as páginas. */
  catalog: CatalogService;
  /** Completa pela fonte os campos que faltam numa Publication. */
  backfill: BackfillService;
};

type ImporterClass = new (deps: ImporterDeps) => ImporterService;

/** As fontes de importação conhecidas. Uma fonte nova entra aqui. */
const IMPORTERS: ImporterClass[] = [PaniniImporterService];

/** Monta repositórios e services sobre um banco (os testes passam o Mongo em memória). */
export async function createServices(db: Db): Promise<Services> {
  const { series, issues, publications } = await createRepositories(db);
  const importerDeps: ImporterDeps = { series, issues, publications };
  const importers = IMPORTERS.map((Importer) => new Importer(importerDeps));
  return {
    importers,
    catalog: new CatalogService({ series, issues, publications }),
    backfill: new BackfillService({ publications, importers }),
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
