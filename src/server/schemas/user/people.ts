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

/**
 * Um Access Request (ver GLOSSARY.md): quem entrou com Google sem convite,
 * na seção "Pedidos de acesso" de "Pessoas".
 */
export const AccessRequestSchema = z.object({
  id: z.string(),
  email: z.email(),
  name: z.string().nullable(),
  avatarUrl: z.url().nullable(),
  /** A última tentativa de entrar; `null` num documento sem ela (os pedidos sempre a gravam). */
  lastAttemptAt: z.date().nullable(),
});

/** O `AccessRequest` a partir do documento `requested`. */
export const AccessRequestFromDocumentSchema = z
  .object({
    _id: z.instanceof(ObjectId),
    email: z.email(),
    name: z.string().nullable(),
    avatarUrl: z.url().nullable(),
    lastAttemptAt: z.date().nullable(),
  })
  .transform(({ _id, ...rest }) => ({ id: _id.toHexString(), ...rest }))
  .pipe(AccessRequestSchema);

/** A saída de `UserService.people`. */
export const PeopleSchema = z.object({
  /** Os pedidos de acesso, da tentativa mais recente para a mais antiga. */
  requests: z.array(AccessRequestSchema),
  /** Os convidados e os ativos, em ordem de nome (os sem nome no fim, por e-mail). */
  users: z.array(PersonSchema),
});

export type Person = z.output<typeof PersonSchema>;
export type AccessRequest = z.output<typeof AccessRequestSchema>;
export type People = z.output<typeof PeopleSchema>;
