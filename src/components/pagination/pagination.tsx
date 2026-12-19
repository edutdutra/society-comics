import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { PaginationLink } from "@/components/pagination/pagination-link";

type PaginationProps = {
  page: number;
  totalPages: number;
  /** O endereço de uma página da lista; quem usa preserva os demais parâmetros. */
  hrefFor: (page: number) => string;
};

/** Um número de página, ou reticências (`page: null`) entre números distantes. */
type PageItem = { key: string; page: number | null };

/**
 * As páginas de uma lista, em links comuns. Mostra a primeira, a última e
 * as vizinhas da atual. Não aparece quando há uma página só.
 */
export function Pagination({ page, totalPages, hrefFor }: PaginationProps) {
  const t = useTranslations("Pagination");
  if (totalPages <= 1) return null;

  let previousHref: string | null = null;
  if (page > 1) previousHref = hrefFor(page - 1);
  let nextHref: string | null = null;
  if (page < totalPages) nextHref = hrefFor(page + 1);

  return (
    <nav aria-label={t("label")} className="flex justify-center">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        <li>
          <PaginationLink href={previousHref} label={t("previous")}>
            <ChevronLeftIcon aria-hidden="true" />
          </PaginationLink>
        </li>
        {pageItems(page, totalPages).map(({ key, page: item }) => (
          <li key={key}>
            {item === null && (
              <span
                aria-hidden="true"
                className="inline-flex size-11 items-center justify-center text-sm text-muted-foreground"
              >
                …
              </span>
            )}
            {item !== null && (
              <PaginationLink
                href={hrefFor(item)}
                label={t("page", { page: item })}
                current={item === page}
              >
                {item}
              </PaginationLink>
            )}
          </li>
        ))}
        <li>
          <PaginationLink href={nextHref} label={t("next")}>
            <ChevronRightIcon aria-hidden="true" />
          </PaginationLink>
        </li>
      </ul>
    </nav>
  );
}

/** A primeira, a última, a atual e as vizinhas dela; reticências no lugar de um salto. */
function pageItems(page: number, totalPages: number): PageItem[] {
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((n) => n >= 1 && n <= totalPages)
    .sort((a, b) => a - b);
  const items: PageItem[] = [];
  let previous = 0;
  for (const n of pages) {
    // pular uma página só não vale reticências: mostra o número dela
    if (n - previous === 2) items.push({ key: `${n - 1}`, page: n - 1 });
    if (n - previous > 2) items.push({ key: `gap-${n}`, page: null });
    items.push({ key: `${n}`, page: n });
    previous = n;
  }
  return items;
}
