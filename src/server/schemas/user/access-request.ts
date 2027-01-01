import { z } from "zod";

/** A saída de `UserService.approve` e `dismiss`: o pedido foi atendido ou dispensado. */
export const AccessRequestResultSchema = z.object({ ok: z.literal(true) });

export type AccessRequestResult = z.output<typeof AccessRequestResultSchema>;
