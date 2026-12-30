import { z } from "zod";
import { EmailSchema } from "@/server/schemas/user/grant-admin";

/**
 * A entrada de `UserService.signIn`: a identidade que o Google devolveu.
 * Só um e-mail verificado entra: com `emailVerified` falso, a validação
 * falha.
 */
export const SignInIdentitySchema = z.object({
  /** O `sub` da conta Google. */
  googleId: z.string().min(1),
  email: EmailSchema,
  emailVerified: z
    .boolean()
    .refine((verified) => verified, "Google e-mail not verified"),
  name: z.string().min(1).nullable(),
  avatarUrl: z.url().nullable(),
});

/**
 * O resultado de entrar: `granted`, com o User que ganha a sessão, ou
 * `requested`, com o e-mail do Access Request que ficou registrado.
 */
export const SignInResultSchema = z.discriminatedUnion("result", [
  z.object({ result: z.literal("granted"), userId: z.string() }),
  z.object({ result: z.literal("requested"), email: z.email() }),
]);

export type SignInIdentity = z.input<typeof SignInIdentitySchema>;
export type SignInResult = z.output<typeof SignInResultSchema>;
