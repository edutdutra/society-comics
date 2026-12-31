import { z } from "zod";

/** A resposta de "Sair": a sessão terminou, ou já não havia uma. */
export const SignOutResultSchema = z.object({ ok: z.literal(true) });

export type SignOutResult = z.output<typeof SignOutResultSchema>;
