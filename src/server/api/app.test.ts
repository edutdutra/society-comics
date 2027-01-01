import type { Db } from "mongodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApi } from "@/server/api/app";
import type { GoogleAuth } from "@/server/api/google-auth";
import { startTestMongo } from "@/server/db/test-db";
import { createRepositories, type Repositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { NewUser } from "@/server/repositories/user-repository";
import type { SignInIdentity } from "@/server/schemas/user/sign-in";
import { createServices, type Services } from "@/server/services";
import { SessionCookie } from "@/server/session-cookie";

let mongo: Awaited<ReturnType<typeof startTestMongo>>;
let db: Db;
let repos: Repositories;
let services: Services;
let api: ReturnType<typeof createApi>;
/** O que o Google falso devolve na troca do código. */
let googleIdentity: SignInIdentity;
/** Se o Google falso está fora do ar. */
let googleDown: boolean;

const ORIGIN = "http://localhost";

/** O Google falso: o código `recusado` falha, como uma troca recusada. */
const google: GoogleAuth = {
  authorizationUrl: async ({ state }) => {
    if (googleDown) throw new Error("discovery failed");
    return new URL(`https://accounts.google.test/auth?state=${state}`);
  },
  identity: async (callback) => {
    if (callback.get("code") === "recusado") throw new Error("code refused");
    return googleIdentity;
  },
};

beforeAll(async () => {
  mongo = await startTestMongo();
  db = mongo.db;
});

afterAll(async () => {
  await mongo.stop();
});

beforeEach(async () => {
  await db.dropDatabase();
  repos = await createRepositories(db);
  services = await createServices(db);
  api = createApi({
    getDb: async () => db,
    getServices: async () => services,
    getGoogle: () => google,
    secureCookies: false,
  });
  googleDown = false;
  googleIdentity = {
    googleId: "g-ana",
    email: "ana@example.com",
    emailVerified: true,
    name: "Ana",
    avatarUrl: null,
  };
});

/** Um documento de `users`, por padrão um User ativo. */
async function user(overrides: Partial<NewUser> = {}) {
  return repos.users.create({
    email: "ana@example.com",
    status: "active",
    role: "member",
    googleId: "g-ana",
    name: "Ana",
    avatarUrl: null,
    lastAttemptAt: null,
    ...overrides,
  });
}

/** Uma Publication mínima, inventada. */
function publication(code: string): NewPublication {
  return {
    source: {
      name: "fake",
      code,
      sku: code,
      kind: "regular",
      url: `https://fake.test/${code.toLowerCase()}`,
    },
    publisherCollection: null,
    isbn: null,
    title: `Publicação ${code}`,
    pages: null,
    binding: null,
    releaseDate: "2026-01-01",
    authors: [],
    editorial: null,
    isPreSale: false,
    coverUrl: null,
    variants: [],
    prices: [],
    contents: [],
    originalContent: { text: null, unparsed: [] },
    pending: false,
    missingFields: [],
  };
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  /** Os cookies, por nome. */
  cookies?: Record<string, string>;
  origin?: string;
  contentType?: string;
};

/** Uma requisição à API, como o navegador a faria do próprio app. */
function request(path: string, options: RequestOptions = {}) {
  const { method = "GET", body, cookies = {}, origin = ORIGIN } = options;
  const headers: Record<string, string> = { origin };
  const cookie = Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
  if (cookie) headers.cookie = cookie;
  let payload: string | undefined;
  if (body !== undefined) {
    payload = JSON.stringify(body);
    headers["content-type"] = options.contentType ?? "application/json";
  }
  return api.request(path, { method, headers, body: payload });
}

/** Os cookies que a resposta grava, por nome, com os atributos de cada um. */
function setCookies(response: Response): Record<string, string> {
  return Object.fromEntries(
    response.headers.getSetCookie().map((line) => {
      const [pair = ""] = line.split(";");
      const name = pair.slice(0, pair.indexOf("="));
      return [name, line];
    }),
  );
}

/** O valor de um cookie gravado pela resposta. */
function cookieValue(response: Response, name: string): string | undefined {
  const line = setCookies(response)[name];
  return line?.split(";")[0]?.slice(name.length + 1);
}

/** O cookie da sessão de um User ativo novo. */
async function sessionOf(overrides: Partial<NewUser> = {}) {
  const created = await user(overrides);
  const { token } = await services.sessions.create(created._id);
  return { user: created, cookies: { [SessionCookie.NAME]: token } };
}

describe("escritas pessoais pedem estar logado", () => {
  it.each<[string, string, unknown]>([
    ["POST", "/api/collection", { publicationId: "x" }],
    ["POST", "/api/collection/undo", { added: [], removed: [] }],
    ["DELETE", "/api/collection/x", undefined],
    ["PUT", "/api/collection/x/y/state", { onOrder: false }],
    ["POST", "/api/wishlist", { publicationId: "x" }],
    ["POST", "/api/wishlist/undo", { added: [], removed: [] }],
    ["DELETE", "/api/wishlist/x/y", undefined],
    ["POST", "/api/followed-collections", { code: "SAGA", scope: "all" }],
    ["DELETE", "/api/followed-collections/SAGA", undefined],
  ])("sem cookie, %s %s dá 401 unauthenticated", async (method, path, body) => {
    const response = await request(path, { method, body });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: "unauthenticated" },
    });
  });

  it("com a sessão, a Collection é do User dela, e a resposta renova o cookie", async () => {
    const { user: ana, cookies } = await sessionOf();
    const [pub] = await repos.publications.createMany([publication("API001")]);
    if (!pub) throw new Error("Publication not seeded");

    const response = await request("/api/collection", {
      method: "POST",
      body: { publicationId: pub._id.toHexString() },
      cookies,
    });

    expect(response.status).toBe(200);
    const mine = await services.catalog.searchPublications(
      { scope: "collection", sort: "added", page: 1 },
      ana._id,
    );
    expect(mine.total).toBe(1);
    const cookie = setCookies(response)[SessionCookie.NAME];
    expect(cookie).toContain(`Max-Age=${SessionCookie.MAX_AGE_SECONDS}`);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
  });

  it("com onOrder, POST /api/collection cria o item a caminho; sem ele, Tenho", async () => {
    const { user: ana, cookies } = await sessionOf();
    const [comprada, chegou] = await repos.publications.createMany([
      publication("API002"),
      publication("API003"),
    ]);
    if (!comprada || !chegou) throw new Error("Publications not seeded");

    for (const [pub, onOrder] of [
      [comprada, true],
      [chegou, undefined],
    ] as const) {
      const response = await request("/api/collection", {
        method: "POST",
        body: { publicationId: pub._id.toHexString(), onOrder },
        cookies,
      });
      expect(response.status).toBe(200);
    }

    const onOrder = await services.catalog.searchPublications(
      { scope: "collection", sort: "added", page: 1, onOrder: true },
      ana._id,
    );
    expect(onOrder.items.map(({ id }) => id)).toEqual([
      comprada._id.toHexString(),
    ]);
  });

  it("um cookie de sessão encerrada dá 401 e apaga o cookie", async () => {
    const { cookies } = await sessionOf();
    await services.sessions.end(cookies[SessionCookie.NAME] ?? "");

    const response = await request("/api/collection/x", {
      method: "DELETE",
      cookies,
    });

    expect(response.status).toBe(401);
    expect(setCookies(response)[SessionCookie.NAME]).toContain("Max-Age=0");
  });

  it("uma escrita com Origin de outro site é recusada com 403", async () => {
    const { cookies } = await sessionOf();

    const response = await request("/api/collection/x", {
      method: "DELETE",
      cookies,
      origin: "https://outro-site.test",
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "forbidden" },
    });
  });

  it("a leitura do Catalog segue aberta para o Visitor", async () => {
    const response = await request("/api/health");

    expect(response.status).toBe(200);
  });
});

describe("entrar com Google", () => {
  /** Começa a entrada e devolve os cookies curtos e o `state` enviado ao Google. */
  async function start(back?: string) {
    let path = "/api/auth/google";
    if (back !== undefined) {
      path += `?voltar=${encodeURIComponent(back)}`;
    }
    const response = await request(path);
    const location = new URL(response.headers.get("location") ?? "");
    const cookies: Record<string, string> = {};
    for (const name of Object.keys(setCookies(response))) {
      cookies[name] = cookieValue(response, name) ?? "";
    }
    return { response, cookies, state: location.searchParams.get("state") };
  }

  /** O retorno do Google com o código e o `state` dados. */
  function callback(
    cookies: Record<string, string>,
    params: Record<string, string>,
  ) {
    const query = new URLSearchParams(params).toString();
    return request(`/api/auth/google/callback?${query}`, { cookies });
  }

  it("leva ao Google com o state e grava os cookies curtos", async () => {
    const { response, cookies, state } = await start("/minha-colecao");

    expect(response.status).toBe(302);
    expect(state).toBeTruthy();
    expect(Object.keys(cookies).sort()).toEqual(
      [...SessionCookie.OAUTH_COOKIES].sort(),
    );
    for (const line of Object.values(setCookies(response))) {
      expect(line).toContain("Max-Age=600");
      expect(line).toContain("HttpOnly");
    }
  });

  it("um convidado entra: ganha a sessão e volta ao destino", async () => {
    await user({ status: "invited", googleId: null });
    const { cookies, state } = await start("/minha-colecao?busca=bat");

    const response = await callback(cookies, {
      code: "ok",
      state: state ?? "",
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/minha-colecao?busca=bat");
    const token = cookieValue(response, SessionCookie.NAME) ?? "";
    expect(await services.sessions.resolve(token)).toMatchObject({
      name: "Ana",
    });
    for (const name of SessionCookie.OAUTH_COOKIES) {
      expect(setCookies(response)[name]).toContain("Max-Age=0");
    }
  });

  it("quem não tem acesso vai a /entrar com o aviso de pedido pendente, sem sessão", async () => {
    const { cookies, state } = await start();

    const response = await callback(cookies, {
      code: "ok",
      state: state ?? "",
    });

    expect(response.headers.get("location")).toBe(
      "/entrar?acesso=pendente&email=ana%40example.com",
    );
    expect(setCookies(response)[SessionCookie.NAME]).toBeUndefined();
  });

  it.each<[string, (state: string) => Record<string, string>]>([
    ["o state errado", () => ({ code: "ok", state: "outro" })],
    ["o código recusado", (state) => ({ code: "recusado", state })],
    [
      "o Google devolvendo um erro",
      (state) => ({ error: "access_denied", state }),
    ],
  ])("com %s, vai a /entrar com a falha", async (_name, params) => {
    await user({ status: "invited", googleId: null });
    const { cookies, state } = await start();

    const response = await callback(cookies, params(state ?? ""));

    expect(response.headers.get("location")).toBe("/entrar?erro=falhou");
    expect(setCookies(response)[SessionCookie.NAME]).toBeUndefined();
  });

  it("com o Google fora do ar, entrar vai a /entrar com a falha", async () => {
    googleDown = true;

    const response = await request("/api/auth/google");

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/entrar?erro=falhou");
  });

  it("sem os cookies curtos, vai a /entrar com a falha", async () => {
    const response = await callback({}, { code: "ok", state: "x" });

    expect(response.headers.get("location")).toBe("/entrar?erro=falhou");
  });

  it("com o e-mail não verificado, vai a /entrar com a falha", async () => {
    await user({ status: "invited", googleId: null });
    googleIdentity = { ...googleIdentity, emailVerified: false };
    const { cookies, state } = await start();

    const response = await callback(cookies, {
      code: "ok",
      state: state ?? "",
    });

    expect(response.headers.get("location")).toBe("/entrar?erro=falhou");
  });

  it.each([
    ["//outro-site.test/x", "/"],
    ["https://outro-site.test", "/"],
    ["/\\outro-site.test", "/"],
    ["/\t/outro-site.test", "/"],
    ["/\n/outro-site.test", "/"],
    ["lista", "/"],
    ["/lista-de-desejos", "/lista-de-desejos"],
  ])("o voltar %s leva a %s", async (back, expected) => {
    await user({ status: "invited", googleId: null });
    const { cookies, state } = await start(back);

    const response = await callback(cookies, {
      code: "ok",
      state: state ?? "",
    });

    expect(response.headers.get("location")).toBe(expected);
  });
});

describe("sair", () => {
  it("encerra a sessão: o cookie é apagado e não vale mais", async () => {
    const { cookies } = await sessionOf();

    const response = await request("/api/auth/sair", {
      method: "POST",
      cookies,
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(setCookies(response)[SessionCookie.NAME]).toContain("Max-Age=0");
    const after = await request("/api/collection/x", {
      method: "DELETE",
      cookies,
    });
    expect(after.status).toBe(401);
  });

  it("sem sessão, responde ok sem erro", async () => {
    const response = await request("/api/auth/sair", { method: "POST" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });
});

describe("Completar pela loja é só do Admin", () => {
  async function backfill(cookies: Record<string, string> = {}) {
    const [pub] = await repos.publications.createMany([publication("BKF001")]);
    if (!pub) throw new Error("Publication not seeded");
    return request(`/api/publications/${pub._id.toHexString()}/backfill`, {
      method: "POST",
      cookies,
    });
  }

  it("sem sessão, dá 401 unauthenticated", async () => {
    const response = await backfill();

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: "unauthenticated" },
    });
  });

  it("com um User comum, dá 403 forbidden", async () => {
    const { cookies } = await sessionOf({ role: "member" });

    const response = await backfill(cookies);

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "forbidden" },
    });
  });

  it("com um Admin, chega ao Backfill", async () => {
    const { cookies } = await sessionOf({ role: "admin" });

    const response = await backfill(cookies);

    // a fonte de teste não tem importador: a resposta é do próprio Backfill
    expect(await response.json()).toMatchObject({
      error: { code: "backfill_source_unsupported" },
    });
  });
});

describe("Pessoas é só do Admin", () => {
  it.each<[string, string, unknown]>([
    ["POST", "/api/users", { email: "bia@example.com" }],
    ["DELETE", "/api/users/6b0000000000000000000000", undefined],
    [
      "POST",
      "/api/access-requests/6b0000000000000000000000/approve",
      undefined,
    ],
    ["DELETE", "/api/access-requests/6b0000000000000000000000", undefined],
  ])("%s %s dá 401 sem sessão e 403 com um member", async (method, path, body) => {
    const visitor = await request(path, { method, body });
    const { cookies } = await sessionOf({ role: "member" });
    const member = await request(path, { method, body, cookies });

    expect(visitor.status).toBe(401);
    expect(member.status).toBe(403);
    expect(await member.json()).toMatchObject({ error: { code: "forbidden" } });
  });

  it("o Admin convida e remove o acesso", async () => {
    const { cookies } = await sessionOf({
      role: "admin",
      email: "ana@example.com",
    });

    const invited = await request("/api/users", {
      method: "POST",
      body: { email: "Bia@Example.com" },
      cookies,
    });
    expect(invited.status).toBe(200);
    const { id } = (await invited.json()) as { id: string };

    const removed = await request(`/api/users/${id}`, {
      method: "DELETE",
      cookies,
    });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ ok: true });
    const { users } = await services.users.people();
    expect(users.map(({ email }) => email)).toEqual(["ana@example.com"]);
  });

  it("o Admin aprova um pedido de acesso e dispensa outro", async () => {
    const { cookies } = await sessionOf({
      role: "admin",
      email: "ana@example.com",
    });
    const pedido = (name: string) =>
      user({
        email: `${name}@example.com`,
        googleId: `g-${name}`,
        name,
        status: "requested",
        lastAttemptAt: new Date(),
      });
    const bia = await pedido("bia");
    const caio = await pedido("caio");

    const approved = await request(
      `/api/access-requests/${bia._id.toHexString()}/approve`,
      { method: "POST", cookies },
    );
    const dismissed = await request(
      `/api/access-requests/${caio._id.toHexString()}`,
      { method: "DELETE", cookies },
    );
    const again = await request(
      `/api/access-requests/${caio._id.toHexString()}`,
      { method: "DELETE", cookies },
    );

    expect(approved.status).toBe(200);
    expect(await approved.json()).toEqual({ ok: true });
    expect(dismissed.status).toBe(200);
    expect(again.status).toBe(404);
    expect(await again.json()).toMatchObject({
      error: { code: "access_request_not_found" },
    });
    const { requests, users } = await services.users.people();
    expect(requests).toEqual([]);
    expect(users.map(({ email }) => email).sort()).toEqual([
      "ana@example.com",
      "bia@example.com",
    ]);
  });

  it("um e-mail inválido dá 400 validation_failed", async () => {
    const { cookies } = await sessionOf({ role: "admin" });

    const response = await request("/api/users", {
      method: "POST",
      body: { email: "não é e-mail" },
      cookies,
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: "validation_failed" },
    });
  });

  it("o Admin não remove o próprio acesso", async () => {
    const { user: ana, cookies } = await sessionOf({ role: "admin" });

    const response = await request(`/api/users/${ana._id.toHexString()}`, {
      method: "DELETE",
      cookies,
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "user_self_change" },
    });
  });
});
