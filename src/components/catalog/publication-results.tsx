import { BookOpenIcon, SearchXIcon } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { EmptyState } from "@/components/empty-state";
import { Pagination } from "@/components/pagination/pagination";
import { buttonVariants } from "@/components/ui/button";
import { RegexUtils } from "@/lib/regex-utils";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import {
  CATALOG_TEXT_MAX_LENGTH,
  CatalogPageSchema,
  type CatalogQuery,
} from "@/server/schemas/catalog/catalog-query";
import { getServices } from "@/server/services";

/** Os parâmetros do endereço, como o Next os entrega à página. */
type SearchParams = UrlParams;

type PublicationResultsProps = {
  searchParams: Promise<SearchParams>;
};

/** O parâmetro do endereço com o número da página. */
const PAGE_PARAM = "pagina";

/** O parâmetro do endereço com o texto da busca, que o formulário do cabeçalho envia. */
const SEARCH_PARAM = "busca";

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
  const query = toQuery(params);
  const result = await catalog.searchPublications(query);
  const t = await getTranslations("Catalog");
  const hrefFor = (page: number) => pageHref(params, page);

  if (result.total === 0 && query.text) {
    return (
      <EmptyState
        icon={SearchXIcon}
        title={t("noResults.title")}
        action={
          <Link href="/" className={buttonVariants({ className: "mt-2" })}>
            {t("noResults.action")}
          </Link>
        }
      >
        <p>{t("noResults.description")}</p>
      </EmptyState>
    );
  }

  if (result.total === 0) {
    return (
      <EmptyState icon={BookOpenIcon} title={t("empty.title")}>
        <p>{t("empty.description")}</p>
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
  const query: CatalogQuery = { sort: "recent", page: readPage(params) };
  const text = params[SEARCH_PARAM];
  if (typeof text === "string" && text.trim()) {
    query.text = text.trim().slice(0, CATALOG_TEXT_MAX_LENGTH);
  }
  return query;
}

/** Só dígitos (nada de `1e3` ou `0x10`) e dentro do que a busca aceita; senão, a primeira. */
function readPage(params: SearchParams): number {
  const value = params[PAGE_PARAM];
  if (typeof value !== "string" || !RegexUtils.POSITIVE_INTEGER.test(value)) {
    return 1;
  }
  const page = CatalogPageSchema.safeParse(Number(value));
  if (!page.success) return 1;
  return page.data;
}

/** A mesma lista na página `page`, com os demais parâmetros; a primeira não leva `pagina`. */
function pageHref(params: SearchParams, page: number): string {
  const { [PAGE_PARAM]: _current, ...others } = params;
  if (page === 1) return UrlUtils.href("/", others);
  return UrlUtils.href("/", { ...others, [PAGE_PARAM]: String(page) });
}
