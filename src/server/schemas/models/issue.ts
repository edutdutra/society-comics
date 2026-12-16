import { ObjectId } from "mongodb";
import { z } from "zod";
import { BaseDocumentSchema } from "@/server/schemas/models/base-document";
import { SeriesRefSchema } from "@/server/schemas/models/series";

/** Issue: uma edição original estrangeira, uma Series mais um número (ver GLOSSARY.md). */
export const IssueSchema = BaseDocumentSchema.extend({
  /** `null` para uma Issue sem número. */
  number: z.string().min(1).nullable(),
  series: SeriesRefSchema,
});

/** A cópia de uma Issue embutida em outros documentos (ADR 0004). */
export const IssueRefSchema = z.object({
  issueId: z.instanceof(ObjectId),
  number: IssueSchema.shape.number,
  series: SeriesRefSchema,
});

export type Issue = z.infer<typeof IssueSchema>;
export type IssueRef = z.infer<typeof IssueRefSchema>;
