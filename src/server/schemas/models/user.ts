import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/**
 * Em que ponto do acesso o documento está: `requested`, um Access Request
 * (entrou com Google sem Invite); `invited`, um Invite de quem ainda não
 * entrou; `active`, um User que já entrou (ver GLOSSARY.md).
 */
export const UserStatusSchema = z.enum(["requested", "invited", "active"]);

/** O papel: `admin` cuida do app. Só tem efeito em `invited` e `active`. */
export const UserRoleSchema = z.enum(["admin", "member"]);

/**
 * Um documento por e-mail: os Users e também os Invites e os Access
 * Requests, distinguidos pelo `status` (spec 0004, "Modelo de dados").
 */
export const UserSchema = BaseDocumentSchema.extend({
  /** Em minúsculas. */
  email: z.email(),
  status: UserStatusSchema,
  role: UserRoleSchema,
  /** O `sub` da conta Google. Nulo até a primeira entrada. */
  googleId: z.string().min(1).nullable(),
  /** Da conta Google, atualizado a cada entrada. */
  name: z.string().min(1).nullable(),
  /** A foto da conta Google, atualizada a cada entrada. */
  avatarUrl: z.url().nullable(),
  /** A última tentativa de entrar sem acesso (a data de um Access Request). */
  lastAttemptAt: z.date().nullable(),
});

export type User = z.infer<typeof UserSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type UserRole = z.infer<typeof UserRoleSchema>;
