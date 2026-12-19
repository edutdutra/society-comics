import { cn } from "cn";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  CatalogParams,
  type SearchParams,
} from "@/components/catalog/catalog-params";

/** Um número de página, ou reticências entre números distantes. */
type PageItem = { key: string; page: number } | { key: string; page: null };

const BOX =
  "inline-flex size-11 items-center justify-center rounded-lg border text-sm font-medium";
const LINK = cn(
  BOX,
  "border-border bg-card hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
);

/**
 * As páginas da lista, em links comuns que preservam os demais parâmetros
 * do endereço. Mostra a primeira, a última e as vizinhas da atual. Não
 * aparece quando há uma página só.
 */
export function Pagination({
  page,
  totalPages,
  params,
}: {
  page: number;
  totalPages: number;
  params: SearchParams;
}) {
  const t = useTranslations("Catalog.pagination");
  if (totalPages <= 1) return null;

  const href = (target: number) => CatalogParams.pageHref(params, target);

  return (
    <nav aria-label={t("label")} className="flex justify-center">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        <li>
          <StepLink
            href={page > 1 && href(page - 1)}
            label={t("previous")}
            icon={ChevronLeftIcon}
          />
        </li>
        {pageItems(page, totalPages).map((item) => (
          <li key={item.key}>
            {item.page === null && <Gap />}
            {item.page === page && (
              <Link
                href={href(item.page)}
                aria-label={t("page", { page: item.page })}
                aria-current="page"
                className={cn(
                  LINK,
                  "border-primary bg-primary text-primary-foreground hover:bg-primary",
                )}
              >
                {item.page}
              </Link>
            )}
            {item.page !== null && item.page !== page && (
              <Link
                href={href(item.page)}
                aria-label={t("page", { page: item.page })}
                className={LINK}
              >
                {item.page}
              </Link>
            )}
          </li>
        ))}
        <li>
          <StepLink
            href={page < totalPages && href(page + 1)}
            label={t("next")}
            icon={ChevronRightIcon}
          />
        </li>
      </ul>
    </nav>
  );
}

/** Anterior ou próxima; sem `href`, não há para onde ir e não é link. */
function StepLink({
  href,
  label,
  icon: Icon,
}: {
  href: string | false;
  label: string;
  icon: LucideIcon;
}) {
  if (!href) {
    return (
      <span aria-hidden="true" className={cn(BOX, "border-border opacity-40")}>
        <Icon className="size-5" />
      </span>
    );
  }
  return (
    <Link href={href} aria-label={label} className={LINK}>
      <Icon aria-hidden="true" className="size-5" />
    </Link>
  );
}

function Gap() {
  return (
    <span
      aria-hidden="true"
      className={cn(BOX, "border-transparent text-muted-foreground")}
    >
      …
    </span>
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
