import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";

/** Series: uma série original, identificada pelo título e pelo ano de início (ver GLOSSARY.md). */
export const SeriesSchema = BaseDocumentSchema.extend({
  /** Título normalizado + `|` + ano (ou vazio). Única. */
  key: z.string().min(1),
  /** Como o título apareceu na primeira vez. */
  title: z.string().min(1),
  startYear: z.number().int().nullable(),
  /** Chaves normalizadas das Series Alias. */
  aliases: z.array(z.string().min(1)),
});

/** A cópia de uma Series embutida em outros documentos (ADR 0004). */
export const SeriesRefSchema = SeriesSchema.pick({
  _id: true,
  title: true,
  startYear: true,
});

export type Series = z.infer<typeof SeriesSchema>;
export type SeriesRef = z.infer<typeof SeriesRefSchema>;
