import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";

type PublicationTotalProps = {
  count: number;
  /** No Catalog, conta Publications; numa lista pessoal, itens (capas). */
  scope: CatalogScope;
};

/** O número em destaque. */
const strong = (chunks: ReactNode) => (
  <span className="font-semibold text-primary">{chunks}</span>
);

/** "**128** publicações", ou "**12** itens" numa lista pessoal: quantos casam com a busca e os filtros. */
export function PublicationTotal({ count, scope }: PublicationTotalProps) {
  const tCatalog = useTranslations("Catalog");
  const tCollection = useTranslations("MyCollection");
  let total = tCatalog.rich("total", { count, strong });
  if (scope === "collection") {
    total = tCollection.rich("total", { count, strong });
  }
  return <p className="text-sm text-muted-foreground">{total}</p>;
}
