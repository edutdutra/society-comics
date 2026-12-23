import Link from "next/link";
import { useTranslations } from "next-intl";
import { PublicationBadges } from "@/components/catalog/publication-badges";
import { PublicationCover } from "@/components/catalog/publication-cover";
import { Badge } from "@/components/ui/badge";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

type PublicationCardProps = {
  publication: PublicationSummary;
};

/**
 * Um item da grade: a capa com os selos (o número na Publisher Collection
 * no canto oposto), o título, sempre com a altura de duas linhas, e, quando
 * a busca casou por uma Issue, a linha "Contém".
 */
export function PublicationCard({ publication }: PublicationCardProps) {
  const t = useTranslations("Catalog");
  const number = publication.publisherCollection?.number;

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
        {number && (
          <Badge variant="neutral" className="absolute top-2 right-2">
            {t("number", { number })}
          </Badge>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-0.5">
        {/* duas linhas sempre: os cartões de uma fileira ficam do mesmo tamanho */}
        <span className="line-clamp-2 min-h-[2lh] text-sm font-semibold group-hover:text-primary group-focus-visible:text-primary">
          {publication.title}
        </span>
        {publication.matchedIssue && (
          <span className="text-xs font-medium text-primary">
            {t("contains", { issue: publication.matchedIssue.name })}
          </span>
        )}
      </div>
    </Link>
  );
}
