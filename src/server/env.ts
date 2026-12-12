import { z } from "zod";

const EnvSchema = z.object({
  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI não definida (veja .env.example)"),
  MONGODB_DB: z.string().min(1).default("society-comics-dev"),
});

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

/**
 * Lê e valida as variáveis de ambiente sob demanda: o build e os testes
 * não precisam delas, só quem realmente fala com o banco.
 */
export function getEnv(): Env {
  cached ??= EnvSchema.parse(process.env);
  return cached;
}
