import { z } from "zod";
import { EmailSchema } from "@/server/schemas/user/email";

/** A entrada de `UserService.invite`: o e-mail da conta Google da pessoa. */
export const InviteInputSchema = z.object({ email: EmailSchema });

/** A saída de `invite`: o User convidado (ou o que já existia). */
export const InviteResultSchema = z.object({ id: z.string() });

export type InviteInput = z.input<typeof InviteInputSchema>;
export type InviteResult = z.output<typeof InviteResultSchema>;
