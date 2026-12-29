import { io } from "next/cache";
import { BeyondEndNotice } from "@/components/catalog/beyond-end-notice";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { EmptyCatalogNotice } from "@/components/catalog/empty-catalog-notice";
import { EmptyCollectionNotice } from "@/components/catalog/empty-collection-notice";
import { NoResultsNotice } from "@/components/catalog/no-results-notice";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { PublicationTotal } from "@/components/catalog/publication-total";
import { Pagination } from "@/components/pagination/pagination";
import { LIST_PARAMS, LIST_QUERY_SCHEMAS } from "@/config/list-params";
import { LIST_SCOPES } from "@/config/list-scopes";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import { getCurrentUserId, getServices } from "@/server/services";

type PublicationResultsProps = {
  searchParams: Promise<UrlParams>;
  /** O Catalog inteiro ou uma lista pessoal. */
  scope: CatalogScope;
};

/**
 * Os filtros, o total com a ordem, a grade e a paginação das Publications
 * da lista pedidas no endereço. Lê o banco a cada visita: fica dentro de
 * `<Suspense>` na página.
 */
export async function PublicationResults({
  searchParams,
  scope,
}: PublicationResultsProps) {
  const params = await searchParams;
  // Com o Partial Prefetching, os parâmetros podem chegar já na
  // pré-renderização; o driver do Mongo lê o relógio (`new Date()`), que
  // só pode rodar durante a requisição.
  await io();
  const [{ catalog }, userId] = await Promise.all([
    getServices(),
    getCurrentUserId(),
  ]);
  const query = LIST_QUERY_SCHEMAS[scope].parse(params);
  const [options, result] = await Promise.all([
    catalog.filterOptions(scope, userId),
    catalog.searchPublications(query, userId),
  ]);
  const { scope: _scope, sort: _sort, page: _page, ...criteria } = query;
  const searched = Object.values(criteria).some((value) => value !== undefined);
  const found = result.items.length > 0;
  const { path } = LIST_SCOPES[scope];
  const hrefFor = (page: number) => pageHref(path, params, page);

  if (result.total === 0 && !searched) {
    if (scope === "collection") return <EmptyCollectionNotice />;
    return <EmptyCatalogNotice />;
  }

  return (
    <div className="flex flex-col gap-6">
      <CatalogFilters options={options} scope={scope}>
        {found && <PublicationTotal count={result.total} scope={scope} />}
      </CatalogFilters>
      {result.total === 0 && <NoResultsNotice href={path} />}
      {result.total > 0 && !found && (
        <BeyondEndNotice href={hrefFor(1)} totalPages={result.totalPages} />
      )}
      {found && (
        <>
          <PublicationGrid items={result.items} scope={scope} />
          <Pagination
            page={result.page}
            totalPages={result.totalPages}
            hrefFor={hrefFor}
          />
        </>
      )}
    </div>
  );
}

/** A mesma lista na página `page`, com os demais parâmetros; a primeira não leva `pagina`. */
function pageHref(path: string, params: UrlParams, page: number): string {
  const { [LIST_PARAMS.page]: _current, ...others } = params;
  if (page === 1) return UrlUtils.href(path, others);
  return UrlUtils.href(path, { ...others, [LIST_PARAMS.page]: String(page) });
}
