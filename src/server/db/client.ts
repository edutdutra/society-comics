import { type Db, MongoClient } from "mongodb";
import {
  describeMongoTarget,
  explainMongoError,
} from "@/server/db/diagnostics";
import { getEnv } from "@/server/env";
import { createLogger } from "@/server/log";

const log = createLogger("mongo");

// Em dev o Next recarrega módulos a cada mudança; guardar o client em
// globalThis evita abrir uma conexão nova a cada hot reload.
const globalForMongo = globalThis as unknown as {
  mongoClient?: Promise<MongoClient>;
};

async function connect(): Promise<MongoClient> {
  const { MONGODB_URI, MONGODB_DB } = getEnv();
  const target = `${describeMongoTarget(MONGODB_URI)}/${MONGODB_DB}`;
  const startedAt = Date.now();
  log.info(`conectando em ${target}...`);

  try {
    const client = await new MongoClient(MONGODB_URI, {
      // falhar em 10s em vez dos 30s padrão: feedback mais rápido em dev
      serverSelectionTimeoutMS: 10_000,
    }).connect();
    log.info(`conectado em ${target} (${Date.now() - startedAt}ms)`);
    return client;
  } catch (error) {
    const { message, hint } = explainMongoError(error);
    log.error(`falha ao conectar em ${target}: ${message}`);
    if (hint) log.error(hint);
    throw error;
  }
}

function getClient(): Promise<MongoClient> {
  if (!globalForMongo.mongoClient) {
    const pending = connect();
    globalForMongo.mongoClient = pending;
    // Uma falha não pode ficar em cache: a próxima chamada tenta de novo.
    pending.catch(() => {
      if (globalForMongo.mongoClient === pending) {
        globalForMongo.mongoClient = undefined;
      }
    });
  }
  return globalForMongo.mongoClient;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(getEnv().MONGODB_DB);
}
