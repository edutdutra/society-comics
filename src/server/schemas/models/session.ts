import { ObjectId } from "mongodb";
import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/**
 * Uma sessão de um User, aberta ao entrar com Google. O token vai só no
 * cookie: o banco guarda o hash dele, e quem lê o banco não consegue se
 * passar por ninguém (spec 0004, "sessions").
 */
export const SessionSchema = BaseDocumentSchema.extend({
  userId: z.instanceof(ObjectId),
  /** SHA-256 do token, em hex. */
  tokenHash: z.string().length(64),
  /** Quando a sessão vence; o Mongo apaga de vez a vencida (índice TTL). */
  expiresAt: z.date(),
  /** A última renovação. */
  renewedAt: z.date(),
});

export type Session = z.infer<typeof SessionSchema>;
