import { BookOpenIcon, SearchXIcon } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import {
  CatalogFilters,
  FILTER_PARAMS,
} from "@/components/catalog/catalog-filters";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import {
  SORT_PARAM,
  SORT_VALUES,
  SortSelect,
} from "@/components/catalog/sort-select";
import { EmptyState } from "@/components/empty-state";
import { SEARCH_FORM_ID } from "@/components/header";
import { Pagination } from "@/components/pagination/pagination";
import { buttonVariants } from "@/components/ui/button";
import { RegexUtils } from "@/lib/regex-utils";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import {
  CATALOG_TEXT_MAX_LENGTH,
  CatalogPageSchema,
  type CatalogQuery,
  CatalogQuerySchema,
  type CatalogSort,
} from "@/server/schemas/catalog/catalog-query";
import type { FilterOptions } from "@/server/schemas/catalog/filter-options";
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
 * Os filtros, o total com a ordem, a grade e a paginação das Publications
 * pedidas no endereço. Lê o banco a cada visita: fica dentro de
 * `<Suspense>` na página.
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
  // a busca vai junto com as opções; só um filtro com valor que não existe
  // no Catalog (um endereço inválido) a faz ir de novo, sem ele
  const requested = toQuery(params);
  const [options, requestedResult] = await Promise.all([
    catalog.filterOptions(),
    catalog.searchPublications(requested),
  ]);
  const missing = missingValues(requested, options);
  let query = requested;
  let result = requestedResult;
  if (missing.length > 0) {
    query = without(requested, missing);
    result = await catalog.searchPublications(query);
  }
  const t = await getTranslations("Catalog");
  const hrefFor = (page: number) => pageHref(params, page);
  // os campos não são controlados: a chave os recria quando o endereço muda
  // (voltar no navegador), para mostrarem os valores dele
  const formKey = JSON.stringify(query);
  const filters = (
    <CatalogFilters key={formKey} options={options} query={query} />
  );

  if (result.total === 0 && hasCriteria(query)) {
    return (
      <ResultsWithFilters filters={filters} sort={query.sort}>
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
      </ResultsWithFilters>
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
      <ResultsWithFilters filters={filters} sort={query.sort}>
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
      </ResultsWithFilters>
    );
  }

  return (
    <ResultsWithFilters filters={filters}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {t.rich("total", {
            count: result.total,
            strong: (chunks) => (
              <span className="font-semibold text-primary">{chunks}</span>
            ),
          })}
        </p>
        <SortSelect key={formKey} sort={query.sort} />
      </div>
      <PublicationGrid items={result.items} />
      <Pagination
        page={result.page}
        totalPages={result.totalPages}
        hrefFor={hrefFor}
      />
    </ResultsWithFilters>
  );
}

type ResultsWithFiltersProps = {
  filters: ReactNode;
  /**
   * A ordem, quando o seletor dela não aparece (nos avisos): vai num campo
   * oculto, para o próximo filtro não a perder.
   */
  sort?: CatalogSort;
  children: ReactNode;
};

/** Os filtros acima do que a lista mostra. */
function ResultsWithFilters({
  filters,
  sort,
  children,
}: ResultsWithFiltersProps) {
  return (
    <div className="flex flex-col gap-6">
      {filters}
      {sort && sort !== "recent" && (
        <input
          type="hidden"
          name={SORT_PARAM}
          form={SEARCH_FORM_ID}
          value={SORT_VALUES[sort]}
        />
      )}
      {children}
    </div>
  );
}

/**
 * O endereço traduzido para a busca, pelo formato: um parâmetro que a busca
 * não aceita é ignorado. Se o valor existe no Catalog, vê `missingValues`.
 */
function toQuery(params: SearchParams): CatalogQuery {
  const fields = CatalogQuerySchema.shape;
  const query: CatalogQuery = {
    sort: readSort(params),
    page: readPage(params),
  };
  const text = single(params, SEARCH_PARAM)?.trim();
  if (text) query.text = text.slice(0, CATALOG_TEXT_MAX_LENGTH);

  const collection = fields.publisherCollection.safeParse(
    single(params, FILTER_PARAMS.publisherCollection),
  );
  if (collection.success && collection.data) {
    query.publisherCollection = collection.data;
  }
  const yearText = single(params, FILTER_PARAMS.year) ?? "";
  if (RegexUtils.POSITIVE_INTEGER.test(yearText)) {
    const year = fields.year.safeParse(Number(yearText));
    if (year.success) query.year = year.data;
  }
  const binding = fields.binding.safeParse(
    single(params, FILTER_PARAMS.binding),
  );
  if (binding.success && binding.data) query.binding = binding.data;
  const editorial = fields.editorial.safeParse(
    single(params, FILTER_PARAMS.editorial),
  );
  if (editorial.success && editorial.data) query.editorial = editorial.data;
  if (single(params, FILTER_PARAMS.preSale) === "1") query.preSale = true;
  if (single(params, FILTER_PARAMS.pending) === "1") query.pending = true;
  return query;
}

/** Os filtros escolhidos cujo valor não existe no Catalog. */
function missingValues(
  query: CatalogQuery,
  options: FilterOptions,
): (keyof CatalogQuery)[] {
  const missing: (keyof CatalogQuery)[] = [];
  const { publisherCollection, year, binding, editorial } = query;
  if (
    publisherCollection &&
    !options.publisherCollections.some((c) => c.code === publisherCollection)
  ) {
    missing.push("publisherCollection");
  }
  if (year && !options.years.includes(year)) missing.push("year");
  if (binding && !options.bindings.includes(binding)) missing.push("binding");
  if (editorial && !options.editorials.includes(editorial)) {
    missing.push("editorial");
  }
  return missing;
}

/** A busca sem os campos `keys`. */
function without(
  query: CatalogQuery,
  keys: (keyof CatalogQuery)[],
): CatalogQuery {
  const entries = Object.entries(query).filter(
    ([key]) => !keys.includes(key as keyof CatalogQuery),
  );
  return Object.fromEntries(entries) as CatalogQuery;
}

/** O valor do parâmetro, se veio uma vez só. */
function single(params: SearchParams, name: string): string | undefined {
  const value = params[name];
  if (typeof value === "string") return value;
  return undefined;
}

/** A ordem pedida; sem ela, ou com um valor desconhecido, a mais recente. */
function readSort(params: SearchParams): CatalogSort {
  const value = single(params, SORT_PARAM);
  const sorts = Object.keys(SORT_VALUES) as CatalogSort[];
  return sorts.find((sort) => SORT_VALUES[sort] === value) ?? "recent";
}

/** Se a pessoa buscou ou filtrou algo: sem resultado, é a busca que não achou. */
function hasCriteria(query: CatalogQuery): boolean {
  const { sort: _sort, page: _page, ...criteria } = query;
  return Object.values(criteria).some((value) => value !== undefined);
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
