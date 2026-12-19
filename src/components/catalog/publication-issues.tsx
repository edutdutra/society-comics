import Link from "next/link";
import { useTranslations } from "next-intl";
import { UrlUtils } from "@/lib/url-utils";
import type { PublicationIssue } from "@/server/schemas/catalog/publication-issue";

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
          {issues.map((issue) => (
            <li key={issue.name}>
              <Link
                href={UrlUtils.href("/", { busca: issue.searchText })}
                className="text-primary underline-offset-4 hover:underline focus-visible:underline"
              >
                {issue.name}
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
