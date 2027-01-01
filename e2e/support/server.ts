/**
 * Servidor de apoio dos testes e2e, o primeiro `webServer` do Playwright:
 * sobe um Mongo em memória com as Publications de `fixtures.ts` e serve as
 * capas de teste. O Next recebe a conexão por variável de ambiente
 * (`playwright.config.ts`); o banco de desenvolvimento não é tocado.
 *
 * - `GET /capas/<nome>.svg`: uma capa desenhada na hora; `quebrada` dá 404.
 * - `POST /catalogo/padrao`: volta o Catalog às Publications de teste (e às
 *   Series e Issues que elas reúnem).
 * - `POST /catalogo/vazio`: esvazia o Catalog.
 * - `POST /pessoal/vazio`: esvazia a Collection e a Wishlist e apaga os
 *   Users e as sessões.
 * - `POST /sessao?papel=member|admin&foto=sim`: cria um User ativo e uma
 *   sessão para ele, sem passar pelo Google, e devolve o token
 *   (`{ token }`). Com `foto=sim`, a conta tem foto (uma capa de teste).
 */
import { createServer } from "node:http";
import { type Db, MongoClient, ObjectId } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createRepositories } from "@/server/repositories";
import type { NewPublication } from "@/server/repositories/publication-repository";
import type { Issue } from "@/server/schemas/models/issue";
import type { Series } from "@/server/schemas/models/series";
import { UserRoleSchema } from "@/server/schemas/models/user";
import { createServices } from "@/server/services";
import {
  ISSUES,
  MONGO_DB,
  MONGO_PORT,
  PUBLICATIONS,
  SERIES,
  SUPPORT_PORT,
} from "./fixtures";

type CatalogFixtures = {
  series: Series[];
  issues: Issue[];
  publications: NewPublication[];
};

const DEFAULT_CATALOG: CatalogFixtures = {
  series: SERIES,
  issues: ISSUES,
  publications: PUBLICATIONS,
};
const EMPTY_CATALOG: CatalogFixtures = {
  series: [],
  issues: [],
  publications: [],
};

async function resetCatalog(db: Db, catalog: CatalogFixtures) {
  await db.dropDatabase();
  const repositories = await createRepositories(db);
  // direto na coleção: o repositório daria ids novos, e as cópias em
  // `contents` já levam estes
  if (catalog.series.length > 0) {
    await db.collection<Series>("series").insertMany(catalog.series);
  }
  if (catalog.issues.length > 0) {
    await db.collection<Issue>("issues").insertMany(catalog.issues);
  }
  await repositories.publications.createMany(catalog.publications);
}

/**
 * Apaga de vez os itens da Collection e da Wishlist, as coleções
 * acompanhadas, os Users e as sessões, para cada teste começar do zero.
 */
async function clearPersonalData(db: Db) {
  await Promise.all(
    [
      "collection_items",
      "wishlist_items",
      "followed_collections",
      "users",
      "sessions",
    ].map((name) => db.collection(name).deleteMany({})),
  );
}

/** Um User ativo com o papel dado e uma sessão aberta para ele: o token. */
async function createSession(
  db: Db,
  role: string,
  withPhoto: boolean,
): Promise<string> {
  const { users } = await createRepositories(db);
  const id = new ObjectId();
  const user = await users.create({
    email: `${role}-${id.toHexString()}@example.com`,
    status: "active",
    role: UserRoleSchema.parse(role),
    googleId: `google-${id.toHexString()}`,
    name: "Pessoa de Teste",
    avatarUrl: avatarUrl(withPhoto),
    lastAttemptAt: null,
  });
  const { sessions } = await createServices(db);
  const { token } = await sessions.create(user._id);
  return token;
}

/**
 * Um Access Request, como o deixa quem entra com Google sem convite: a
 * mesma entrada do app (`UserService.signIn`).
 */
async function createAccessRequest(db: Db, name: string, email: string) {
  const { users } = await createServices(db);
  await users.signIn({
    googleId: `google-${email}`,
    email,
    emailVerified: true,
    name,
    avatarUrl: null,
  });
}

/** A foto da conta de teste: uma capa servida aqui, ou nenhuma. */
function avatarUrl(withPhoto: boolean): string | null {
  if (!withPhoto) return null;
  return `http://localhost:${SUPPORT_PORT}/capas/foto.svg`;
}

/** Um retângulo com o nome: basta para ver que a capa carregou. */
function coverSvg(name: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300"><rect width="200" height="300" fill="#64748b"/><text x="100" y="150" fill="#fff" font-family="sans-serif" font-size="18" text-anchor="middle">${name}</text></svg>`;
}

/** O nome em `/capas/<nome>.svg`, ou `null` se o caminho não é de capa. */
function coverName(pathname: string): string | null {
  const prefix = "/capas/";
  const suffix = ".svg";
  if (!pathname.startsWith(prefix) || !pathname.endsWith(suffix)) return null;
  return pathname.slice(prefix.length, -suffix.length);
}

async function main() {
  const mongo = await MongoMemoryServer.create({
    instance: { port: MONGO_PORT },
  });
  const client = await new MongoClient(mongo.getUri()).connect();
  const db = client.db(MONGO_DB);
  await resetCatalog(db, DEFAULT_CATALOG);

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${SUPPORT_PORT}`);
    try {
      if (req.method === "POST" && url.pathname === "/catalogo/padrao") {
        await resetCatalog(db, DEFAULT_CATALOG);
        res.writeHead(204).end();
        return;
      }
      if (req.method === "POST" && url.pathname === "/catalogo/vazio") {
        await resetCatalog(db, EMPTY_CATALOG);
        res.writeHead(204).end();
        return;
      }
      if (req.method === "POST" && url.pathname === "/sessao") {
        const token = await createSession(
          db,
          url.searchParams.get("papel") ?? "member",
          url.searchParams.get("foto") === "sim",
        );
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ token }));
        return;
      }
      if (req.method === "POST" && url.pathname === "/pedido") {
        await createAccessRequest(
          db,
          url.searchParams.get("nome") ?? "Pessoa Pedindo",
          url.searchParams.get("email") ?? "pedido@example.com",
        );
        res.writeHead(204).end();
        return;
      }
      if (req.method === "POST" && url.pathname === "/pessoal/vazio") {
        await clearPersonalData(db);
        res.writeHead(204).end();
        return;
      }
      const cover = coverName(url.pathname);
      if (cover && cover !== "quebrada") {
        res.writeHead(200, { "content-type": "image/svg+xml" });
        res.end(coverSvg(cover));
        return;
      }
      if (url.pathname === "/") {
        res.writeHead(200).end("ok");
        return;
      }
      res.writeHead(404).end();
    } catch (error) {
      console.error(error);
      res.writeHead(500).end();
    }
  });

  server.listen(SUPPORT_PORT, () => {
    console.info(
      `apoio e2e em http://localhost:${SUPPORT_PORT}, Mongo em ${mongo.getUri()}`,
    );
  });

  const stop = async () => {
    server.close();
    await client.close();
    await mongo.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
