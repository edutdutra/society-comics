import Link from "next/link";
import { useTranslations } from "next-intl";
import type { PublicationIssue } from "@/server/types/catalog";

type PublicationIssuesProps = {
  /** Na ordem da Publication. */
  issues: PublicationIssue[];
};

/** As edições originais que a Publication reúne, cada uma levando à busca por ela. */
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
          {issues.map((issue) => {
            const name = issueName(issue);
            return (
              <li key={name}>
                <Link
                  href={searchHref(issue)}
                  className="text-primary underline-offset-4 hover:underline focus-visible:underline"
                >
                  {name}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** `Batman (2016) #45`; sem ano ou sem número, a parte some. */
function issueName(issue: PublicationIssue): string {
  const parts = [issue.seriesTitle];
  if (issue.startYear !== null) parts.push(`(${issue.startYear})`);
  if (issue.number !== null) parts.push(`#${issue.number}`);
  return parts.join(" ");
}

/** A busca pela Issue: `/?busca=Batman (2016) 45`, no formato que a busca lê. */
function searchHref(issue: PublicationIssue): string {
  const parts = [issue.seriesTitle];
  if (issue.startYear !== null) parts.push(`(${issue.startYear})`);
  if (issue.number !== null) parts.push(issue.number);
  return `/?${new URLSearchParams({ busca: parts.join(" ") })}`;
}
