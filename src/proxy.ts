import { type NextRequest, NextResponse } from "next/server";
import { usesSecureCookies } from "@/server/env";
import { SessionCookie } from "@/server/session-cookie";

/**
 * Regrava o cookie da sessão com mais 30 dias a cada navegação, só
 * reenviando o valor que já existe: não consulta o banco, porque roda em
 * toda navegação, inclusive nas pré-carregadas (spec 0004, "Cookie da
 * sessão"). Um Server Component não grava cookie; quem confere a sessão
 * são as páginas e a API.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  const token = request.cookies.get(SessionCookie.NAME)?.value;
  if (token) {
    response.cookies.set(SessionCookie.NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SessionCookie.MAX_AGE_SECONDS,
      secure: usesSecureCookies(),
    });
  }
  return response;
}

export const config = {
  matcher: [
    {
      // as páginas: a API regrava o cookie por conta própria
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      has: [{ type: "cookie", key: "sc_session" }],
    },
  ],
};
