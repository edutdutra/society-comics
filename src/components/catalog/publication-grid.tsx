import { useTranslations } from "next-intl";
import { PublicationCard } from "@/components/catalog/publication-card";
import { LIST_SCOPES } from "@/config/list-scopes";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import type { PublicationSummary } from "@/server/schemas/catalog/publication-summary";

/** 2 colunas no celular em pé, 3 deitado, 4 no tablet e 6 no computador. */
export const PUBLICATION_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

type PublicationGridProps = {
  items: PublicationSummary[];
  scope: CatalogScope;
  /** Se quem vê é um User: só ele vê as ações dos cartões. */
  signedIn: boolean;
};

/**
 * As Publications de uma página da lista, em cartões. Numa lista pessoal, a
 * mesma Publication pode vir com duas capas: a chave leva o `coverSku`.
 */
export function PublicationGrid({
  items,
  scope,
  signedIn,
}: PublicationGridProps) {
  const t = useTranslations(LIST_SCOPES[scope].messages);
  return (
    <ul aria-label={t("listLabel")} className={PUBLICATION_GRID}>
      {items.map((publication) => (
        <li key={`${publication.id}:${publication.coverSku}`}>
          <PublicationCard
            publication={publication}
            scope={scope}
            signedIn={signedIn}
          />
        </li>
      ))}
    </ul>
  );
}
