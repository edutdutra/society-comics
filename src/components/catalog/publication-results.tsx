import { io } from "next/cache";
import { z } from "zod";
import { BeyondEndNotice } from "@/components/catalog/beyond-end-notice";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { EmptyCatalogNotice } from "@/components/catalog/empty-catalog-notice";
import { EmptyCollectionNotice } from "@/components/catalog/empty-collection-notice";
import { LIST_SCOPES, SORT_OPTIONS } from "@/components/catalog/list-scopes";
import { NoResultsNotice } from "@/components/catalog/no-results-notice";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { PublicationTotal } from "@/components/catalog/publication-total";
import { Pagination } from "@/components/pagination/pagination";
import { RegexUtils } from "@/lib/regex-utils";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import {
  CATALOG_TEXT_MAX_LENGTH,
  CatalogPageSchema,
  type CatalogQuery,
  CatalogQuerySchema,
  type CatalogScope,
} from "@/server/schemas/catalog/catalog-query";
import { getCurrentUserId, getServices } from "@/server/services";

type PublicationResultsProps = {
  searchParams: Promise<UrlParams>;
  /** O Catalog inteiro ou uma lista pessoal. */
  scope: CatalogScope;
};

const { publisherCollection } = CatalogQuerySchema.shape;

/** Um número escrito só com dígitos (nada de `1e3` ou `0x10`). */
const DigitsSchema = z
  .string()
  .regex(RegexUtils.POSITIVE_INTEGER)
  .transform(Number);

/** Uma caixa marcada no formulário vai como `1`. */
const CheckedSchema = z.literal("1").transform(() => true as const);

/** O valor ignorado quando é inválido: um parâmetro errado não quebra a página. */
const ignoreInvalid = <T extends z.ZodType>(schema: T) =>
  schema.optional().catch(undefined);

/**
 * Do endereço para a busca da lista. Os nomes são os dos campos do
 * `CatalogFilters`; `ordem` aceita só as ordens da lista, e sem ela vale a
 * primeira.
 */
const paramsSchemaFor = (scope: CatalogScope) => {
  const { sorts } = LIST_SCOPES[scope];
  const [defaultSort] = sorts;
  return z
    .object({
      busca: ignoreInvalid(
        z
          .string()
          .trim()
          .min(1)
          .transform((text) => text.slice(0, CATALOG_TEXT_MAX_LENGTH)),
      ),
      colecao: ignoreInvalid(publisherCollection),
      "pre-venda": ignoreInvalid(CheckedSchema),
      pendentes: ignoreInvalid(CheckedSchema),
      ordem: z
        .enum(sorts)
        .catch(defaultSort)
        .transform((sort) => SORT_OPTIONS[sort].sort),
      pagina: DigitsSchema.pipe(CatalogPageSchema).catch(1),
    })
    .transform(
      (params): CatalogQuery => ({
        scope,
        text: params.busca,
        publisherCollection: params.colecao,
        preSale: params["pre-venda"],
        pending: params.pendentes,
        sort: params.ordem,
        page: params.pagina,
      }),
    );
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
  const query = paramsSchemaFor(scope).parse(params);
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
  const { pagina: _current, ...others } = params;
  if (page === 1) return UrlUtils.href(path, others);
  return UrlUtils.href(path, { ...others, pagina: String(page) });
}
