import { BookOpenIcon, SearchXIcon } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination";
import { buttonVariants } from "@/components/ui/button";
import { RegexUtils } from "@/lib/regex-utils";
import { getServices } from "@/server/services";
import type { CatalogQuery } from "@/server/types/catalog";

/** Os parâmetros do endereço, como o Next os entrega à página. */
type SearchParams = Record<string, string | string[] | undefined>;

type PublicationResultsProps = {
  searchParams: Promise<SearchParams>;
};

/** O parâmetro do endereço com o número da página. */
const PAGE_PARAM = "pagina";

/**
 * Acima disto, a página é tratada como inválida: o deslocamento no banco
 * (`(página - 1) × 24`) precisa continuar sendo um inteiro que ele aceita.
 */
const MAX_PAGE = 100_000;

/**
 * O total, a grade e a paginação das Publications pedidas no endereço. Lê
 * o banco a cada visita: fica dentro de `<Suspense>` na página.
 */
export async function PublicationResults({
  searchParams,
}: PublicationResultsProps) {
  const params = await searchParams;
  // Com o Partial Prefetching, os parâmetros podem chegar já na
  // pré-renderização; o driver do Mongo lê o relógio (`new Date()`), que
  // só pode rodar durante a requisição.
  await io();
  const { catalog } = await getServices();
  const result = await catalog.searchPublications(toQuery(params));
  const t = await getTranslations("Catalog");
  const hrefFor = (page: number) => pageHref(params, page);

  if (result.total === 0) {
    return (
      <EmptyState icon={BookOpenIcon} title={t("empty.title")}>
        <p>{t("empty.description")}</p>
        <code className="rounded-lg bg-muted px-3 py-2 font-mono text-sm text-foreground">
          {t.raw("empty.command")}
        </code>
      </EmptyState>
    );
  }

  if (result.items.length === 0) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title={t("beyondEnd.title")}
        action={
          <Link
            href={hrefFor(1)}
            className={buttonVariants({ className: "mt-2" })}
          >
            {t("beyondEnd.action")}
          </Link>
        }
      >
        <p>{t("beyondEnd.description", { totalPages: result.totalPages })}</p>
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted-foreground">
        {t.rich("total", {
          count: result.total,
          strong: (chunks) => (
            <span className="font-semibold text-primary">{chunks}</span>
          ),
        })}
      </p>
      <PublicationGrid items={result.items} />
      <Pagination
        page={result.page}
        totalPages={result.totalPages}
        hrefFor={hrefFor}
      />
    </div>
  );
}

/** O endereço traduzido para a busca; um parâmetro inválido é ignorado. */
function toQuery(params: SearchParams): CatalogQuery {
  return { sort: "recent", page: readPage(params) };
}

function readPage(params: SearchParams): number {
  const value = params[PAGE_PARAM];
  if (typeof value !== "string" || !RegexUtils.POSITIVE_INTEGER.test(value)) {
    return 1;
  }
  const page = Number(value);
  if (page > MAX_PAGE) return 1;
  return page;
}

/** A mesma lista na página `page`, com os demais parâmetros; a primeira não leva `pagina`. */
function pageHref(params: SearchParams, page: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === PAGE_PARAM || value === undefined) continue;
    for (const item of [value].flat()) search.append(key, item);
  }
  if (page > 1) search.set(PAGE_PARAM, String(page));
  const query = search.toString();
  if (!query) return "/";
  return `/?${query}`;
}
