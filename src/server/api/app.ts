import { Hono } from "hono";
import type { Db } from "mongodb";
import { explainMongoError } from "@/server/db/diagnostics";
import { createLogger } from "@/server/log";

const log = createLogger("api");

export type ApiDeps = {
  getDb: () => Promise<Db>;
};

/**
 * A API HTTP do app (ver docs/adr/0003). Recebe as dependências por
 * parâmetro para que os testes injetem um banco em memória.
 */
export function createApi(deps: ApiDeps) {
  return new Hono().basePath("/api").get("/health", async (c) => {
    try {
      const db = await deps.getDb();
      await db.command({ ping: 1 });
      return c.json({ status: "ok", db: "up" } as const);
    } catch (error) {
      log.error(
        `/health: banco indisponível: ${explainMongoError(error).message}`,
      );
      return c.json({ status: "degraded", db: "down" } as const, 503);
    }
  });
}

/** Tipo usado pelo cliente tipado (`hono/client`) no frontend. */
export type ApiType = ReturnType<typeof createApi>;
