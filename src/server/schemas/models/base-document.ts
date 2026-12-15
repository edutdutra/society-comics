import { ObjectId } from "mongodb";
import { z } from "zod";

/**
 * Campos que todo documento do Mongo tem. Quem os preenche é o
 * `BaseRepository`, nunca quem chama: `createdAt` e `updatedAt` na
 * criação e em cada alteração, `deletedAt` no soft delete.
 */
export const BaseDocumentSchema = z.object({
  _id: z.instanceof(ObjectId),
  createdAt: z.date(),
  updatedAt: z.date(),
  /** Soft delete: preenchido quando o documento é apagado; as leituras o ignoram. */
  deletedAt: z.date().nullable(),
});

export type BaseDocument = z.infer<typeof BaseDocumentSchema>;
