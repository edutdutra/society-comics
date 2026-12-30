import { Hono } from "hono";
import { type RequestIdVariables, requestId } from "hono/request-id";
import type { Db, ObjectId } from "mongodb";
import { handleError, handleNotFound } from "@/server/api/error-handler";
import { ServiceUnavailableError, validate } from "@/server/errors";
import { AddToCollectionSchema } from "@/server/schemas/collection/add-to-collection";
import { CollectionChangeSchema } from "@/server/schemas/collection/collection-change";
import { AddToWishlistSchema } from "@/server/schemas/wishlist/add-to-wishlist";
import { WishlistChangeSchema } from "@/server/schemas/wishlist/wishlist-change";
import type { Services } from "@/server/services";

export type ApiDeps = {
  getDb: () => Promise<Db>;
  getServices: () => Promise<Services>;
  /** Quem está usando o app (até o login, o dono). */
  getCurrentUserId: () => Promise<ObjectId>;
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
      // Collection: marca uma capa da Publication (sem ela, a principal) como de quem usa
      .post("/collection", async (c) => {
        const body = await c.req.json().catch(() => null);
        const { publicationId, coverSku } = validate(
          AddToCollectionSchema,
          body,
        );
        const [{ collection }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(await collection.add(userId, publicationId, coverSku));
      })
      // Collection: desfaz uma escrita pela mudança que ela devolveu
      .post("/collection/undo", async (c) => {
        const body = await c.req.json().catch(() => null);
        const change = validate(CollectionChangeSchema, body);
        const [{ collection }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(await collection.undo(userId, change));
      })
      // Collection: tira todas as capas da Publication
      .delete("/collection/:publicationId", async (c) => {
        const [{ collection }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(
          await collection.remove(userId, c.req.param("publicationId")),
        );
      })
      // Collection: tira só uma capa da Publication (um cartão de "Minha coleção")
      .delete("/collection/:publicationId/:coverSku", async (c) => {
        const [{ collection }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        const { publicationId, coverSku } = c.req.param();
        return c.json(await collection.remove(userId, publicationId, coverSku));
      })
      // Wishlist: quer uma capa da Publication (com `null`, qualquer capa)
      .post("/wishlist", async (c) => {
        const body = await c.req.json().catch(() => null);
        const { publicationId, coverSku } = validate(AddToWishlistSchema, body);
        const [{ wishlist }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(await wishlist.add(userId, publicationId, coverSku));
      })
      // Wishlist: desfaz uma escrita pela mudança que ela devolveu
      .post("/wishlist/undo", async (c) => {
        const body = await c.req.json().catch(() => null);
        const change = validate(WishlistChangeSchema, body);
        const [{ wishlist }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(await wishlist.undo(userId, change));
      })
      // Wishlist: tira todos os desejos da Publication
      .delete("/wishlist/:publicationId", async (c) => {
        const [{ wishlist }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        return c.json(
          await wishlist.remove(userId, c.req.param("publicationId")),
        );
      })
      // Wishlist: tira só o desejo por uma capa (um cartão da Lista de desejos)
      .delete("/wishlist/:publicationId/:coverSku", async (c) => {
        const [{ wishlist }, userId] = await Promise.all([
          deps.getServices(),
          deps.getCurrentUserId(),
        ]);
        const { publicationId, coverSku } = c.req.param();
        return c.json(await wishlist.remove(userId, publicationId, coverSku));
      })
  );
}

/** Tipo usado pelo cliente tipado (`hono/client`) no frontend. */
export type ApiType = ReturnType<typeof createApi>;
