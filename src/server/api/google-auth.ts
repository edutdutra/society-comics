import * as client from "openid-client";
import { getGoogleEnv } from "@/server/env";
import type { SignInIdentity } from "@/server/schemas/user/sign-in";

/** O que protege o retorno do Google: o `state` e o verificador do PKCE. */
export type OAuthChecks = {
  state: string;
  codeVerifier: string;
};

/**
 * O login com Google, do ponto de vista da API: o endereço que leva ao
 * Google e a troca do retorno pela identidade. A API o recebe injetado, e
 * os testes passam um falso (spec 0004, "Login com Google").
 */
export type GoogleAuth = {
  authorizationUrl(checks: OAuthChecks): Promise<URL>;
  /**
   * Troca o código do retorno (os parâmetros do endereço de retorno) pela
   * identidade, conferindo o `state` e o PKCE. Falha se o Google recusar.
   */
  identity(
    callback: URLSearchParams,
    checks: OAuthChecks,
  ): Promise<SignInIdentity>;
};

/** O caminho do retorno do Google, cadastrado no Google Cloud. */
export const GOOGLE_CALLBACK_PATH = "/api/auth/google/callback";

/** O emissor OpenID do Google, de onde vem a configuração (discovery). */
const GOOGLE_ISSUER = new URL("https://accounts.google.com");

const SCOPES = "openid email profile";

/**
 * O `GoogleAuth` de verdade, sobre o `openid-client`: descobre a
 * configuração do Google na primeira entrada, e valida o ID token que
 * chega na troca do código. Lê as variáveis só quando alguém entra.
 */
export function createGoogleAuth(): GoogleAuth {
  let config: Promise<client.Configuration> | undefined;
  const configuration = () => {
    if (!config) {
      const env = getGoogleEnv();
      const pending = client.discovery(
        GOOGLE_ISSUER,
        env.GOOGLE_CLIENT_ID,
        env.GOOGLE_CLIENT_SECRET,
      );
      config = pending;
      // uma falha (Google fora do ar) não fica em cache
      pending.catch(() => {
        if (config === pending) config = undefined;
      });
    }
    return config;
  };
  const redirectUri = () =>
    new URL(GOOGLE_CALLBACK_PATH, getGoogleEnv().APP_URL);

  return {
    async authorizationUrl({ state, codeVerifier }) {
      return client.buildAuthorizationUrl(await configuration(), {
        redirect_uri: redirectUri().href,
        scope: SCOPES,
        state,
        code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
        code_challenge_method: "S256",
      });
    },
    async identity(callback, { state, codeVerifier }) {
      // o endereço de retorno vem do APP_URL, não do host da requisição:
      // o `redirect_uri` da troca tem que ser o cadastrado
      const current = redirectUri();
      current.search = callback.toString();
      const tokens = await client.authorizationCodeGrant(
        await configuration(),
        current,
        { pkceCodeVerifier: codeVerifier, expectedState: state },
      );
      const claims = tokens.claims();
      if (!claims) throw new Error("Google returned no ID token");
      return {
        googleId: claims.sub,
        email: String(claims.email ?? ""),
        emailVerified: claims.email_verified === true,
        name:
          typeof claims.name === "string" && claims.name ? claims.name : null,
        avatarUrl: typeof claims.picture === "string" ? claims.picture : null,
      };
    },
  };
}

/** Um `state` e um verificador do PKCE novos, para uma entrada. */
export function newOAuthChecks(): OAuthChecks {
  return {
    state: client.randomState(),
    codeVerifier: client.randomPKCECodeVerifier(),
  };
}
