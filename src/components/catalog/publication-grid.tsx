import { useTranslations } from "next-intl";
import { PublicationCard } from "@/components/catalog/publication-card";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

/** 2 colunas no celular em pé, 3 deitado, 4 no tablet e 6 no computador. */
export const PUBLICATION_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

type PublicationGridProps = {
  items: PublicationSummary[];
  scope: CatalogScope;
};

/**
 * As Publications de uma página da lista, em cartões. Numa lista pessoal, a
 * mesma Publication pode vir com duas capas: a chave leva o `coverSku`.
 */
export function PublicationGrid({ items, scope }: PublicationGridProps) {
  const tCatalog = useTranslations("Catalog");
  const tCollection = useTranslations("MyCollection");
  let label = tCatalog("listLabel");
  if (scope === "collection") label = tCollection("listLabel");
  return (
    <ul aria-label={label} className={PUBLICATION_GRID}>
      {items.map((publication) => (
        <li key={`${publication.id}:${publication.coverSku}`}>
          <PublicationCard publication={publication} />
        </li>
      ))}
    </ul>
  );
}
