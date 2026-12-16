import { type Db, MongoClient } from "mongodb";
import { RegexUtils } from "@/lib/regex-utils";
import { getEnv } from "@/server/env";
import { ServiceUnavailableError } from "@/server/errors";
import { createLogger } from "@/server/log";

const log = createLogger("mongo");

// Em dev o Next recarrega módulos a cada mudança; guardar o client em
// globalThis evita abrir uma conexão nova a cada hot reload.
const globalForMongo = globalThis as unknown as {
  mongoClient?: Promise<MongoClient>;
};

async function connect(): Promise<MongoClient> {
  const { MONGODB_URI, MONGODB_DB } = getEnv();
  // só o host, nunca usuário e senha
  const host = MONGODB_URI.match(RegexUtils.CONNECTION_STRING_HOST)?.[1] ?? "?";
  const target = `${host}/${MONGODB_DB}`;
  const startedAt = Date.now();
  log.info(`conectando em ${target}...`);

  try {
    const client = await new MongoClient(MONGODB_URI, {
      // falhar em 10s em vez dos 30s padrão: feedback mais rápido em dev
      serverSelectionTimeoutMS: 10_000,
    }).connect();
    log.info(`conectado em ${target} (${Date.now() - startedAt}ms)`);
    return client;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    log.error(`falha ao conectar em ${target}: ${message}`);
    const hint = connectionHint(message);
    if (hint) log.error(`provável causa: ${hint}`);
    throw new ServiceUnavailableError(
      "database_unavailable",
      `Could not connect to MongoDB at ${target}`,
      { cause },
    );
  }
}

/** Dica para os erros de conexão mais comuns com o Atlas. */
function connectionHint(message: string): string | undefined {
  if (RegexUtils.MONGO_IP_BLOCKED.test(message))
    return "seu IP não está liberado no Network Access do Atlas.";
  if (RegexUtils.MONGO_BAD_AUTH.test(message))
    return "usuário ou senha incorretos na MONGODB_URI.";
  if (RegexUtils.MONGO_HOST_NOT_FOUND.test(message))
    return "host do cluster errado na MONGODB_URI ou sem internet.";
  return undefined;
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

/** Fecha a conexão, se houver (para processos curtos, como o CLI). */
export async function closeDb(): Promise<void> {
  const pending = globalForMongo.mongoClient;
  globalForMongo.mongoClient = undefined;
  if (!pending) return;
  const client = await pending.catch(() => undefined);
  await client?.close();
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(getEnv().MONGODB_DB);
}
