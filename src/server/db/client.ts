import { type Db, MongoClient } from "mongodb";
import { getEnv } from "@/server/env";

// Em dev o Next recarrega módulos a cada mudança; guardar o client em
// globalThis evita abrir uma conexão nova a cada hot reload.
const globalForMongo = globalThis as unknown as {
  mongoClient?: Promise<MongoClient>;
};

function getClient(): Promise<MongoClient> {
  globalForMongo.mongoClient ??= new MongoClient(
    getEnv().MONGODB_URI,
  ).connect();
  return globalForMongo.mongoClient;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(getEnv().MONGODB_DB);
}
