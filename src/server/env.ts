import { z } from "zod";

const EnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI não definida (veja .env.example)"),
  MONGODB_DB: z.string().min(1).default("society-comics-dev"),
  /**
   * A base do endereço público do app (`https://…` em produção): dá o
   * endereço de retorno do Google e o cookie `secure`. Opcional fora do
   * login (os testes e o e2e não o usam).
   */
  APP_URL: z.url().optional(),
});

/** As variáveis do login com Google, exigidas só quando alguém entra. */
const GoogleEnvSchema = z.object({
  GOOGLE_CLIENT_ID: z
    .string()
    .min(1, "GOOGLE_CLIENT_ID não definida (veja .env.example)"),
  GOOGLE_CLIENT_SECRET: z
    .string()
    .min(1, "GOOGLE_CLIENT_SECRET não definida (veja .env.example)"),
  APP_URL: z.url("APP_URL não definida (veja .env.example)"),
});

export type Env = z.infer<typeof EnvSchema>;
export type GoogleEnv = z.infer<typeof GoogleEnvSchema>;

let cached: Env | undefined;
let cachedGoogle: GoogleEnv | undefined;

/**
 * Lê e valida as variáveis de ambiente sob demanda: o build e os testes
 * não precisam delas, só quem realmente fala com o banco.
 */
export function getEnv(): Env {
  cached ??= EnvSchema.parse(process.env);
  return cached;
}

/** As variáveis do login com Google; falha se alguma faltar. */
export function getGoogleEnv(): GoogleEnv {
  cachedGoogle ??= GoogleEnvSchema.parse(process.env);
  return cachedGoogle;
}

/**
 * Se os cookies saem com `secure`: quando o app é servido por `https`.
 * Não exige o resto do ambiente, porque o `proxy` também a usa.
 */
export function usesSecureCookies(): boolean {
  const appUrl = EnvSchema.shape.APP_URL.safeParse(process.env.APP_URL);
  return appUrl.success && appUrl.data?.startsWith("https://") === true;
}
