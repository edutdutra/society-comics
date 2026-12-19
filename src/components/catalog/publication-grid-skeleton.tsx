import { PUBLICATION_GRID } from "@/components/catalog/publication-grid";

/** Os cartões do esqueleto: duas linhas no computador. */
const SKELETON_CARDS = Array.from({ length: 12 }, (_, i) => `skeleton-${i}`);

/** A grade enquanto os resultados carregam: capas e linhas em `muted`, sem brilho. */
export function PublicationGridSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <div className="h-5 w-32 rounded-sm bg-muted" />
      <div className={PUBLICATION_GRID}>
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
