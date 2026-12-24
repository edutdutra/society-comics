import { Hono } from "hono";
import { type RequestIdVariables, requestId } from "hono/request-id";
import type { Db } from "mongodb";
import { handleError, handleNotFound } from "@/server/api/error-handler";
import { ServiceUnavailableError } from "@/server/errors";
import type { Services } from "@/server/services";

export type ApiDeps = {
  getDb: () => Promise<Db>;
  getServices: () => Promise<Services>;
};

/**
 * A API HTTP do app (ver docs/adr/0003). Recebe as dependências por
 * parâmetro para que os testes injetem um banco em memória.
 * Erros: lance AppError (src/server/errors.ts); o handler central responde.
 */
export function createApi(deps: ApiDeps) {
  return (
    new Hono<{ Variables: RequestIdVariables }>()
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
      })
      // Backfill: completa pela fonte os campos que faltam na Publication
      .post("/publications/:id/backfill", async (c) => {
        const { backfill } = await deps.getServices();
        return c.json(await backfill.backfill(c.req.param("id")));
      })
  );
}

/** Tipo usado pelo cliente tipado (`hono/client`) no frontend. */
export type ApiType = ReturnType<typeof createApi>;
