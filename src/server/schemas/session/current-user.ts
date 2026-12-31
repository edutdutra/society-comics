import { ObjectId } from "mongodb";
import { z } from "zod";
import { UserRoleSchema } from "@/server/schemas/models/user";

/** Quem está usando o app, pela sessão: o que as páginas e a API precisam. */
export const CurrentUserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  role: UserRoleSchema,
});

/** O `CurrentUser` a partir do documento do User. */
export const CurrentUserFromDocumentSchema = z
  .object({
    _id: z.instanceof(ObjectId),
    name: z.string().nullable(),
    avatarUrl: z.url().nullable(),
    role: UserRoleSchema,
  })
  .transform(({ _id, ...rest }) => ({ id: _id.toHexString(), ...rest }))
  .pipe(CurrentUserSchema);

/** Uma sessão aberta: o token, que vai só no cookie, e quando vence. */
export const CreatedSessionSchema = z.object({
  token: z.string().min(1),
  expiresAt: z.date(),
});

export type CurrentUser = z.output<typeof CurrentUserSchema>;
export type CreatedSession = z.output<typeof CreatedSessionSchema>;
