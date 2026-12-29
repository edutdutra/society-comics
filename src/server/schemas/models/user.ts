import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/** User: quem usa o app, com a própria Collection e Wishlist (ver GLOSSARY.md). */
export const UserSchema = BaseDocumentSchema.extend({
  /** O dono do app: até existir login, o único User. */
  isOwner: z.boolean(),
  /** Nulo até o login. */
  name: z.string().min(1).nullable(),
});

export type User = z.infer<typeof UserSchema>;
