import type { BrowserContext } from "@playwright/test";
import { SUPPORT_PORT } from "./fixtures";

const SUPPORT = `http://localhost:${SUPPORT_PORT}`;

/** O cookie da sessão (`SessionCookie.NAME`). */
const SESSION_COOKIE = "sc_session";

/** Volta o Catalog às Publications de teste. */
export async function useDefaultCatalog() {
  await fetch(`${SUPPORT}/catalogo/padrao`, { method: "POST" });
}

/** Esvazia a Collection e a Wishlist e apaga os Users e as sessões. */
export async function clearPersonalData() {
  await fetch(`${SUPPORT}/pessoal/vazio`, { method: "POST" });
}

/** Um pedido de acesso de quem entrou com Google sem convite. */
export async function createAccessRequest(name: string, email: string) {
  const query = new URLSearchParams({ nome: name, email });
  await fetch(`${SUPPORT}/pedido?${query}`, { method: "POST" });
}

/** Esvazia o Catalog. */
export async function useEmptyCatalog() {
  await fetch(`${SUPPORT}/catalogo/vazio`, { method: "POST" });
}

/**
 * Entra no app como um User novo com o papel dado, sem passar pelo
 * Google: o servidor de apoio abre a sessão, e o cookie vai para o
 * navegador do teste.
 */
export async function signIn(
  context: BrowserContext,
  role: "member" | "admin" = "member",
  { withPhoto = false }: { withPhoto?: boolean } = {},
) {
  const query = new URLSearchParams({ papel: role });
  if (withPhoto) query.set("foto", "sim");
  const response = await fetch(`${SUPPORT}/sessao?${query}`, {
    method: "POST",
  });
  const { token } = (await response.json()) as { token: string };
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: token,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

/** Cada teste pessoal começa com as listas vazias e logado como um User comum. */
export async function startSignedIn({ context }: { context: BrowserContext }) {
  await clearPersonalData();
  await signIn(context);
}
