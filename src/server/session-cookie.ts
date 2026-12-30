import type { CookieOptions } from "hono/utils/cookie";

/**
 * Os cookies do login (spec 0004, "Cookie da sessão"): o da sessão e os
 * curtos, que guardam o state, o PKCE e o destino enquanto a pessoa está
 * no Google. A API, o `proxy` e as páginas leem os nomes daqui.
 */
export class SessionCookie {
  /** O cookie com o token da sessão. */
  static readonly NAME = "sc_session";

  /** A validade do cookie da sessão: 30 dias, regravados a cada uso. */
  static readonly MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

  /** O `state` enviado ao Google. */
  static readonly OAUTH_STATE = "sc_oauth_state";

  /** O verificador do PKCE. */
  static readonly OAUTH_VERIFIER = "sc_oauth_verifier";

  /** O caminho para onde voltar depois de entrar. */
  static readonly OAUTH_BACK = "sc_oauth_back";

  static readonly OAUTH_COOKIES = [
    SessionCookie.OAUTH_STATE,
    SessionCookie.OAUTH_VERIFIER,
    SessionCookie.OAUTH_BACK,
  ] as const;

  /** A validade dos cookies curtos: 10 minutos para passar pelo Google. */
  static readonly OAUTH_MAX_AGE_SECONDS = 10 * 60;

  /** O caminho dos cookies curtos: só as rotas de entrar os recebem. */
  static readonly OAUTH_PATH = "/api/auth";

  /** As opções do cookie da sessão. */
  static sessionOptions(secure: boolean): CookieOptions {
    return {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: SessionCookie.MAX_AGE_SECONDS,
      secure,
    };
  }

  /** As opções dos cookies curtos do OAuth. */
  static oauthOptions(secure: boolean): CookieOptions {
    return {
      httpOnly: true,
      sameSite: "Lax",
      path: SessionCookie.OAUTH_PATH,
      maxAge: SessionCookie.OAUTH_MAX_AGE_SECONDS,
      secure,
    };
  }
}
