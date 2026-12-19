import { cn } from "cn";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { PublicationCover } from "@/components/catalog/publication-cover";
import type { PublicationSummary } from "@/server/services/catalog/catalog-service";

/** Um item da grade: a capa com os selos, o título e a Publisher Collection. */
export function PublicationCard({
  publication,
}: {
  publication: PublicationSummary;
}) {
  const t = useTranslations("Catalog");
  const collection = publication.publisherCollection;
  let collectionLine: string | null = null;
  if (collection?.number) {
    collectionLine = t("collectionNumber", {
      collection: collection.name,
      number: collection.number,
    });
  } else if (collection) {
    collectionLine = collection.name;
  }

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
        <div className="absolute top-2 left-2 flex flex-col items-start gap-1">
          {publication.isPreSale && (
            <Badge className="bg-presale text-presale-foreground">
              {t("preSale")}
            </Badge>
          )}
          {publication.pending && (
            <Badge className="bg-pending text-pending-foreground">
              {t("pending")}
            </Badge>
          )}
          {publication.coverCount > 1 && (
            <Badge className="bg-primary text-primary-foreground">
              {t("coverCount", { count: publication.coverCount })}
            </Badge>
          )}
        </div>
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        <span className="line-clamp-2 text-sm font-semibold group-hover:text-primary group-focus-visible:text-primary">
          {publication.title}
        </span>
        {collectionLine && (
          <span className="text-xs text-muted-foreground">
            {collectionLine}
          </span>
        )}
      </div>
    </Link>
  );
}

function Badge({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "rounded-sm px-2 py-[3px] text-[11px] leading-tight font-semibold",
        className,
      )}
    >
      {children}
    </span>
  );
}
