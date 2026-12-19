import { useTranslations } from "next-intl";
import { PublicationCard } from "@/components/catalog/publication-card";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

/** 2 colunas no celular em pé, 3 deitado, 4 no tablet e 6 no computador. */
export const PUBLICATION_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

type PublicationGridProps = {
  items: PublicationSummary[];
};

/** As Publications de uma página da lista, em cartões. */
export function PublicationGrid({ items }: PublicationGridProps) {
  const t = useTranslations("Catalog");
  return (
    <ul aria-label={t("listLabel")} className={PUBLICATION_GRID}>
      {items.map((publication) => (
        <li key={publication.id}>
          <PublicationCard publication={publication} />
        </li>
      ))}
    </ul>
  );
}
