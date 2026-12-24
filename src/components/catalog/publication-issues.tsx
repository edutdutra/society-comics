import { useTranslations } from "next-intl";
import type { PublicationIssue } from "@/server/schemas/catalog/publication-issue";

type PublicationIssuesProps = {
  /** Na ordem da Publication. */
  issues: PublicationIssue[];
};

/** As edições originais que a Publication reúne, em texto, na ordem dela. */
export function PublicationIssues({ issues }: PublicationIssuesProps) {
  const t = useTranslations("Publication.issues");
  return (
    <section
      aria-labelledby="publication-issues"
      className="flex flex-col gap-3"
    >
      <h2 id="publication-issues" className="text-lg font-semibold">
        {t("title")}
      </h2>
      {issues.length === 0 && (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
      {issues.length > 0 && (
        <ol className="flex flex-col gap-2">
          {issues.map((issue) => (
            <li key={issue.name}>{issue.name}</li>
          ))}
        </ol>
      )}
    </section>
  );
}
