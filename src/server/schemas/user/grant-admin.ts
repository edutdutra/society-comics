import { ObjectId } from "mongodb";
import { z } from "zod";
import { UserStatusSchema } from "@/server/schemas/models/user";

/**
 * O e-mail como o app o guarda: sem espaços nas pontas e em minúsculas, o
 * que faz da mesma conta com outra caixa o mesmo documento.
 */
export const EmailSchema = z.string().trim().toLowerCase().pipe(z.email());

/** A entrada de `UserService.grantAdmin`: o e-mail que vira Admin. */
export const GrantAdminInputSchema = z.object({ email: EmailSchema });

/**
 * O que `grantAdmin` fez:
 * - `adopted`: o e-mail ficou com o dono provisório, e com a Collection e
 *   a Wishlist dele;
 * - `created`: um Admin novo, convidado;
 * - `restored`: um e-mail apagado voltou, como Admin;
 * - `granted`: um e-mail que já existia virou Admin (ou continuou).
 */
export const GrantAdminOutcomeSchema = z.enum([
  "adopted",
  "created",
  "restored",
  "granted",
]);

/** A saída de `grantAdmin`. */
export const GrantAdminResultSchema = z.object({
  userId: z.string(),
  email: z.email(),
  /** `active` se a conta Google já entrou alguma vez, `invited` se não. */
  status: UserStatusSchema,
  outcome: GrantAdminOutcomeSchema,
});

/** A saída de `grantAdmin` a partir do documento gravado e do que foi feito. */
export const GrantAdminResultFromDocumentSchema = z
  .object({
    _id: z.instanceof(ObjectId),
    email: z.email(),
    status: UserStatusSchema,
    outcome: GrantAdminOutcomeSchema,
  })
  .transform(({ _id, ...rest }) => ({ userId: _id.toHexString(), ...rest }))
  .pipe(GrantAdminResultSchema);

export type GrantAdminInput = z.input<typeof GrantAdminInputSchema>;
export type GrantAdminOutcome = z.output<typeof GrantAdminOutcomeSchema>;
export type GrantAdminResult = z.output<typeof GrantAdminResultSchema>;
