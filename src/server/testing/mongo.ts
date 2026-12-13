import { type Db, MongoClient } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";

/**
 * Sobe um Mongo real em memória para o arquivo de teste.
 * Uso: `const mongo = await startTestMongo()` no beforeAll e
 * `await mongo.stop()` no afterAll.
 */
export async function startTestMongo(): Promise<{
  db: Db;
  stop: () => Promise<void>;
}> {
  const server = await MongoMemoryServer.create();
  const client = await new MongoClient(server.getUri()).connect();
  return {
    db: client.db("test"),
    stop: async () => {
      await client.close();
      await server.stop();
    },
  };
}
