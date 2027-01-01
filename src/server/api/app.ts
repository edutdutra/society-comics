import { type Context, Hono, type Next } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { type RequestIdVariables, requestId } from "hono/request-id";
import { type Db, ObjectId } from "mongodb";
import { handleError, handleNotFound } from "@/server/api/error-handler";
import { type GoogleAuth, newOAuthChecks } from "@/server/api/google-auth";
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  validate,
} from "@/server/errors";
import { createLogger } from "@/server/log";
import { AddToCollectionSchema } from "@/server/schemas/collection/add-to-collection";
import { CollectionChangeSchema } from "@/server/schemas/collection/collection-change";
import { SetOnOrderSchema } from "@/server/schemas/collection/on-order-change";
import { FollowCollectionSchema } from "@/server/schemas/follow/follow-collection";
import type { CurrentUser } from "@/server/schemas/session/current-user";
import { ReturnPathSchema } from "@/server/schemas/session/return-path";
import { SignOutResultSchema } from "@/server/schemas/session/sign-out";
import { InviteInputSchema } from "@/server/schemas/user/invite";
import { AddToWishlistSchema } from "@/server/schemas/wishlist/add-to-wishlist";
import { WishlistChangeSchema } from "@/server/schemas/wishlist/wishlist-change";
import type { Services } from "@/server/services";
import { SessionCookie } from "@/server/session-cookie";

const log = createLogger("auth");

export type ApiDeps = {
  getDb: () => Promise<Db>;
  getServices: () => Promise<Services>;
  /** O login com Google; só é chamado quando alguém entra. */
  getGoogle: () => GoogleAuth;
  /** Se os cookies saem com `secure` (o app servido por `https`). */
  secureCookies: boolean;
};

type ApiEnv = {
  Variables: RequestIdVariables & {
    /** Quem está usando o app, pela sessão; `null` para o Visitor. */
    user: CurrentUser | null;
  };
};

/** Para onde vai quem tentou entrar, em `/entrar`. */
const SIGN_IN_PAGE = "/entrar";

/**
 * A API HTTP do app (ver docs/adr/0003). Recebe as dependências por
 * parâmetro para que os testes injetem um banco em memória.
 * Erros: lance AppError (src/server/errors.ts); o handler central responde.
 *
 * Toda requisição passa pela sessão (`sc_session`): o User fica no
 * contexto, e cada rota declara se exige estar logado (`userIdOf`).
 */
export function createApi(deps: ApiDeps) {
  const { secureCookies } = deps;

  /** O User da sessão, ou `unauthenticated` (401) para o Visitor. */
  const userIdOf = (c: Context<ApiEnv>): ObjectId => {
    const user = c.get("user");
    if (!user) {
      throw new UnauthorizedError("unauthenticated", "Sign in required");
    }
    return new ObjectId(user.id);
  };

  /**
   * O Admin da sessão: `unauthenticated` (401) ao Visitor, `forbidden`
   * (403) ao User comum.
   */
  const adminIdOf = (c: Context<ApiEnv>): ObjectId => {
    const userId = userIdOf(c);
    if (c.get("user")?.role !== "admin") {
      throw new ForbiddenError("forbidden", "Admin required", {
        context: { userId },
      });
    }
    return userId;
  };

  /**
   * Resolve a sessão do cookie. Válida, o cookie ganha mais 30 dias;
   * inválida (vencida, encerrada, de quem perdeu o acesso), sai.
   */
  const session = async (c: Context<ApiEnv>, next: Next) => {
    const token = getCookie(c, SessionCookie.NAME);
    let user: CurrentUser | null = null;
    if (token) {
      const { sessions } = await deps.getServices();
      user = await sessions.resolve(token);
      if (user) {
        setCookie(
          c,
          SessionCookie.NAME,
          token,
          SessionCookie.sessionOptions(secureCookies),
        );
      } else {
        deleteCookie(c, SessionCookie.NAME, { path: "/" });
      }
    }
    c.set("user", user);
    await next();
  };

  /**
   * As escritas só valem vindas do próprio app: o `csrf` do Hono confere
   * a origem das que um formulário de outro site conseguiria mandar, e a
   * recusa vira `forbidden` no formato de erro da API.
   */
  const sameOrigin = csrf();
  const csrfGuard = async (c: Context<ApiEnv>, next: Next) => {
    try {
      await sameOrigin(c, next);
    } catch (error) {
      if (error instanceof HTTPException && error.status === 403) {
        throw new ForbiddenError("forbidden", "Cross-site write refused", {
          context: { origin: c.req.header("origin") },
        });
      }
      throw error;
    }
  };

  /** Apaga os cookies curtos do OAuth. */
  const clearOAuthCookies = (c: Context<ApiEnv>) => {
    for (const name of SessionCookie.OAUTH_COOKIES) {
      deleteCookie(c, name, { path: SessionCookie.OAUTH_PATH });
    }
  };

  return (
    new Hono<ApiEnv>()
      .basePath("/api")
      .use(requestId())
      .onError(handleError)
      .notFound(handleNotFound)
      .use(csrfGuard)
      .use(session)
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
      // Entrar: guarda o state, o PKCE e o destino em cookies curtos e leva ao Google
      .get("/auth/google", async (c) => {
        const checks = newOAuthChecks();
        const back = ReturnPathSchema.parse(c.req.query("voltar"));
        let url: URL;
        try {
          url = await deps.getGoogle().authorizationUrl(checks);
        } catch (error) {
          // o Google fora do ar, ou o login sem as variáveis
          log.error("Google sign-in could not start", error);
          return c.redirect(`${SIGN_IN_PAGE}?erro=falhou`);
        }
        const options = SessionCookie.oauthOptions(secureCookies);
        setCookie(c, SessionCookie.OAUTH_STATE, checks.state, options);
        setCookie(
          c,
          SessionCookie.OAUTH_VERIFIER,
          checks.codeVerifier,
          options,
        );
        setCookie(c, SessionCookie.OAUTH_BACK, back, options);
        return c.redirect(url.href);
      })
      // Entrar: o retorno do Google. Com acesso, abre a sessão e volta ao
      // destino; sem acesso, avisa do pedido; com qualquer falha, avisa dela
      .get("/auth/google/callback", async (c) => {
        const state = getCookie(c, SessionCookie.OAUTH_STATE);
        const codeVerifier = getCookie(c, SessionCookie.OAUTH_VERIFIER);
        const back = ReturnPathSchema.parse(
          getCookie(c, SessionCookie.OAUTH_BACK),
        );
        clearOAuthCookies(c);
        const failed = `${SIGN_IN_PAGE}?erro=falhou`;
        const callback = new URL(c.req.url).searchParams;
        if (!state || !codeVerifier || callback.get("state") !== state) {
          log.warn("Google sign-in without a matching state");
          return c.redirect(failed);
        }
        // a pessoa cancelou na tela do Google, ou ele recusou o pedido
        if (callback.has("error") || !callback.get("code")) {
          log.warn("Google sign-in refused", callback.get("error"));
          return c.redirect(failed);
        }
        try {
          const identity = await deps
            .getGoogle()
            .identity(callback, { state, codeVerifier });
          const { users, sessions } = await deps.getServices();
          const result = await users.signIn(identity);
          if (result.result === "requested") {
            const query = new URLSearchParams({
              acesso: "pendente",
              email: result.email,
            });
            return c.redirect(`${SIGN_IN_PAGE}?${query}`);
          }
          const { token } = await sessions.create(new ObjectId(result.userId));
          setCookie(
            c,
            SessionCookie.NAME,
            token,
            SessionCookie.sessionOptions(secureCookies),
          );
          return c.redirect(back);
        } catch (error) {
          log.warn("Google sign-in failed", error);
          return c.redirect(failed);
        }
      })
      // Sair: encerra a sessão deste aparelho e apaga o cookie
      .post("/auth/sair", async (c) => {
        const token = getCookie(c, SessionCookie.NAME);
        if (token) {
          const { sessions } = await deps.getServices();
          await sessions.end(token);
        }
        deleteCookie(c, SessionCookie.NAME, { path: "/" });
        return c.json(SignOutResultSchema.parse({ ok: true }));
      })
      // Backfill (só Admin): completa pela fonte os campos que faltam na Publication
      .post("/publications/:id/backfill", async (c) => {
        adminIdOf(c);
        const { backfill } = await deps.getServices();
        return c.json(await backfill.backfill(c.req.param("id")));
      })
      // Pessoas (só Admin): convida um e-mail
      .post("/users", async (c) => {
        adminIdOf(c);
        const body = await c.req.json().catch(() => null);
        const input = validate(InviteInputSchema, body);
        const { users } = await deps.getServices();
        return c.json(await users.invite(input));
      })
      // Pessoas (só Admin): remove o acesso de alguém
      .delete("/users/:id", async (c) => {
        const adminId = adminIdOf(c);
        const { users } = await deps.getServices();
        return c.json(await users.revoke(adminId, c.req.param("id")));
      })
      // Pessoas (só Admin): aprova um pedido de acesso
      .post("/access-requests/:id/approve", async (c) => {
        adminIdOf(c);
        const { users } = await deps.getServices();
        return c.json(await users.approve(c.req.param("id")));
      })
      // Pessoas (só Admin): dispensa um pedido de acesso
      .delete("/access-requests/:id", async (c) => {
        adminIdOf(c);
        const { users } = await deps.getServices();
        return c.json(await users.dismiss(c.req.param("id")));
      })
      // Collection: marca uma capa da Publication (sem ela, a principal) como de quem usa; com `onOrder`, a caminho
      .post("/collection", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const { publicationId, coverSku, onOrder } = validate(
          AddToCollectionSchema,
          body,
        );
        const { collection } = await deps.getServices();
        return c.json(
          await collection.add(userId, publicationId, coverSku, onOrder),
        );
      })
      // Collection: desfaz uma escrita pela mudança que ela devolveu
      .post("/collection/undo", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const change = validate(CollectionChangeSchema, body);
        const { collection } = await deps.getServices();
        return c.json(await collection.undo(userId, change));
      })
      // Collection: tira todas as capas da Publication
      .delete("/collection/:publicationId", async (c) => {
        const userId = userIdOf(c);
        const { collection } = await deps.getServices();
        return c.json(
          await collection.remove(userId, c.req.param("publicationId")),
        );
      })
      // Collection: tira só uma capa da Publication (um cartão de "Minha coleção")
      .delete("/collection/:publicationId/:coverSku", async (c) => {
        const userId = userIdOf(c);
        const { collection } = await deps.getServices();
        const { publicationId, coverSku } = c.req.param();
        return c.json(await collection.remove(userId, publicationId, coverSku));
      })
      // Collection: troca o estado de uma capa, a caminho ou "Tenho" (o "Chegou")
      .put("/collection/:publicationId/:coverSku/state", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const { onOrder } = validate(SetOnOrderSchema, body);
        const { collection } = await deps.getServices();
        const { publicationId, coverSku } = c.req.param();
        return c.json(
          await collection.setOnOrder(userId, publicationId, coverSku, onOrder),
        );
      })
      // Wishlist: quer uma capa da Publication (com `null`, qualquer capa)
      .post("/wishlist", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const { publicationId, coverSku } = validate(AddToWishlistSchema, body);
        const { wishlist } = await deps.getServices();
        return c.json(await wishlist.add(userId, publicationId, coverSku));
      })
      // Wishlist: desfaz uma escrita pela mudança que ela devolveu
      .post("/wishlist/undo", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const change = validate(WishlistChangeSchema, body);
        const { wishlist } = await deps.getServices();
        return c.json(await wishlist.undo(userId, change));
      })
      // Wishlist: tira todos os desejos da Publication
      .delete("/wishlist/:publicationId", async (c) => {
        const userId = userIdOf(c);
        const { wishlist } = await deps.getServices();
        return c.json(
          await wishlist.remove(userId, c.req.param("publicationId")),
        );
      })
      // Wishlist: tira só o desejo por uma capa (um cartão da Lista de desejos)
      .delete("/wishlist/:publicationId/:coverSku", async (c) => {
        const userId = userIdOf(c);
        const { wishlist } = await deps.getServices();
        const { publicationId, coverSku } = c.req.param();
        return c.json(await wishlist.remove(userId, publicationId, coverSku));
      })
      // Followed Collection: acompanha uma coleção da editora, desejando os números escolhidos
      .post("/followed-collections", async (c) => {
        const userId = userIdOf(c);
        const body = await c.req.json().catch(() => null);
        const { code, scope } = validate(FollowCollectionSchema, body);
        const { follows } = await deps.getServices();
        return c.json(await follows.follow(userId, code, scope));
      })
      // Followed Collection: deixa de acompanhar; os desejos ficam
      .delete("/followed-collections/:code", async (c) => {
        const userId = userIdOf(c);
        const { follows } = await deps.getServices();
        return c.json(await follows.unfollow(userId, c.req.param("code")));
      })
  );
}

/** Tipo usado pelo cliente tipado (`hono/client`) no frontend. */
export type ApiType = ReturnType<typeof createApi>;
