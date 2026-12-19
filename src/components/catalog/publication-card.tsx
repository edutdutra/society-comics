import Link from "next/link";
import { useTranslations } from "next-intl";
import { PublicationBadges } from "@/components/catalog/publication-badges";
import { PublicationCover } from "@/components/catalog/publication-cover";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

type PublicationCardProps = {
  publication: PublicationSummary;
};

/**
 * Um item da grade: a capa com os selos, o título, a Publisher Collection e,
 * quando a busca casou por uma Issue, a linha "Contém".
 */
export function PublicationCard({ publication }: PublicationCardProps) {
  const t = useTranslations("Catalog");
  const collection = publication.publisherCollection;

  return (
    <Link
      href={`/publicacoes/${publication.id}`}
      className="group flex h-full flex-col gap-2.5 rounded-xl bg-card p-2.5 shadow-card transition-shadow hover:shadow-md focus-visible:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="relative">
        <PublicationCover
          src={publication.coverUrl}
          title={publication.title}
          fallbackLabel={t("noCover")}
        />
        <PublicationBadges
          isPreSale={publication.isPreSale}
          pending={publication.pending}
          coverCount={publication.coverCount}
          className="absolute top-2 left-2 flex-col items-start"
        />
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        <span className="line-clamp-2 text-sm font-semibold group-hover:text-primary group-focus-visible:text-primary">
          {publication.title}
        </span>
        {collection && (
          <span className="text-xs text-muted-foreground">
            {collection.name}
            {collection.number &&
              ` · ${t("number", { number: collection.number })}`}
          </span>
        )}
        {publication.matchedIssue && (
          <span className="text-xs font-medium text-primary">
            {t("contains", { issue: publication.matchedIssue.name })}
          </span>
        )}
      </div>
    </Link>
  );
}
