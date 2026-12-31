import { z } from "zod";

/** A saída de `UserService.revoke`: o acesso saiu. */
export const RevokeResultSchema = z.object({ ok: z.literal(true) });

export type RevokeResult = z.output<typeof RevokeResultSchema>;
