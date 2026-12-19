import { z } from "zod";
import { type IssueRef, IssueRefSchema } from "@/server/schemas/models/issue";

/** Uma Issue reunida numa Publication, como as páginas a mostram. */
export const PublicationIssueSchema = z.object({
  /** O nome da Issue, como no glossário: `Batman (2016) #45`. */
  name: z.string().min(1),
  /** O texto que a busca lê para achar a Issue: `Batman (2016) 45`. */
  searchText: z.string().min(1),
});

/** Da cópia da Issue guardada na Publication (ADR 0004) para a forma das páginas. */
export const PublicationIssueFromRefSchema = IssueRefSchema.transform(
  (ref) => ({
    name: issueText(ref, "#"),
    searchText: issueText(ref, ""),
  }),
).pipe(PublicationIssueSchema);

/** Série, ano entre parênteses e número com o prefixo; sem ano ou sem número, a parte some. */
function issueText(ref: IssueRef, numberPrefix: string): string {
  const parts = [ref.series.title];
  if (ref.series.startYear !== null) parts.push(`(${ref.series.startYear})`);
  if (ref.number !== null) parts.push(`${numberPrefix}${ref.number}`);
  return parts.join(" ");
}

export type PublicationIssue = z.output<typeof PublicationIssueSchema>;
