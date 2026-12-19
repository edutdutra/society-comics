import { useTranslations } from "next-intl";
import { PublicationCard } from "@/components/catalog/publication-card";
import type { PublicationSummary } from "@/server/services/catalog/catalog-service";

/** 2 colunas no celular em pé, 3 deitado, 4 no tablet e 6 no computador. */
const GRID =
  "grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";

/** Os cartões do esqueleto: duas linhas no computador. */
const SKELETON_CARDS = Array.from({ length: 12 }, (_, i) => `skeleton-${i}`);

export function PublicationGrid({ items }: { items: PublicationSummary[] }) {
  const t = useTranslations("Catalog");
  return (
    <ul aria-label={t("listLabel")} className={GRID}>
      {items.map((publication) => (
        <li key={publication.id}>
          <PublicationCard publication={publication} />
        </li>
      ))}
    </ul>
  );
}

/** A grade enquanto os resultados carregam: capas e linhas em `muted`, sem brilho. */
export function PublicationGridSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="h-5 w-32 rounded-sm bg-muted" />
      <div className={GRID}>
        {SKELETON_CARDS.map((key) => (
          <div
            key={key}
            className="flex flex-col gap-2.5 rounded-xl bg-card p-2.5 shadow-card"
          >
            <div className="aspect-[2/3] w-full rounded-sm bg-muted" />
            <div className="h-3.5 w-4/5 rounded-sm bg-muted" />
            <div className="h-3 w-1/2 rounded-sm bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
