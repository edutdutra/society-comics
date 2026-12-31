import { ObjectId } from "mongodb";
import { z } from "zod";
import { UserRoleSchema } from "@/server/schemas/models/user";

/** Quem tem acesso ao app, na página "Pessoas". */
export const PersonSchema = z.object({
  id: z.string(),
  email: z.email(),
  /** `null` para quem ainda não entrou. */
  name: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  status: z.enum(["invited", "active"]),
  role: UserRoleSchema,
});

/** A `Person` a partir do documento do User. */
export const PersonFromDocumentSchema = z
  .object({
    _id: z.instanceof(ObjectId),
    email: z.email(),
    name: z.string().nullable(),
    avatarUrl: z.url().nullable(),
    status: z.enum(["invited", "active"]),
    role: UserRoleSchema,
  })
  .transform(({ _id, ...rest }) => ({ id: _id.toHexString(), ...rest }))
  .pipe(PersonSchema);

/** A saída de `UserService.people`. */
export const PeopleSchema = z.object({
  /** Os convidados e os ativos, em ordem de nome (os sem nome no fim, por e-mail). */
  users: z.array(PersonSchema),
});

export type Person = z.output<typeof PersonSchema>;
export type People = z.output<typeof PeopleSchema>;
