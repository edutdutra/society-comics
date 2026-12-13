import { Hono } from "hono";
import { type RequestIdVariables, requestId } from "hono/request-id";
import type { Db } from "mongodb";
import { handleError, handleNotFound } from "@/server/api/error-handler";
import { ServiceUnavailableError } from "@/server/errors";

export type ApiDeps = {
  getDb: () => Promise<Db>;
};

/**
 * A API HTTP do app (ver docs/adr/0003). Recebe as dependências por
 * parâmetro para que os testes injetem um banco em memória.
 * Erros: lance AppError (src/server/errors.ts); o handler central responde.
 */
export function createApi(deps: ApiDeps) {
  return new Hono<{ Variables: RequestIdVariables }>()
    .basePath("/api")
    .use(requestId())
    .onError(handleError)
    .notFound(handleNotFound)
    .get("/health", async (c) => {
      const db = await deps.getDb();
      try {
        await db.command({ ping: 1 });
      } catch (cause) {
        throw new ServiceUnavailableError(
          "database_unavailable",
          "MongoDB ping failed",
          { cause },
        );
      }
      return c.json({ status: "ok" } as const);
    });
}

/** Tipo usado pelo cliente tipado (`hono/client`) no frontend. */
export type ApiType = ReturnType<typeof createApi>;
