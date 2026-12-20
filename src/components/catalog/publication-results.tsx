import { io } from "next/cache";
import { z } from "zod";
import { BeyondEndNotice } from "@/components/catalog/beyond-end-notice";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { EmptyCatalogNotice } from "@/components/catalog/empty-catalog-notice";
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
} from "@/server/schemas/catalog/catalog-query";
import { getServices } from "@/server/services";

type PublicationResultsProps = {
  searchParams: Promise<UrlParams>;
};

const { year, publisherCollection, binding, editorial } =
  CatalogQuerySchema.shape;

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

/** O valor de `ordem` no endereço para cada ordem. */
const SORTS = {
  recentes: "recent",
  titulo: "title",
  numero: "number",
} as const;

/** Do endereço para a busca. Os nomes são os dos campos do `CatalogFilters`. */
const CatalogParamsSchema = z
  .object({
    busca: ignoreInvalid(
      z
        .string()
        .trim()
        .min(1)
        .transform((text) => text.slice(0, CATALOG_TEXT_MAX_LENGTH)),
    ),
    colecao: ignoreInvalid(publisherCollection),
    ano: ignoreInvalid(DigitsSchema.pipe(year.unwrap())),
    encadernacao: ignoreInvalid(binding),
    linha: ignoreInvalid(editorial),
    "pre-venda": ignoreInvalid(CheckedSchema),
    pendentes: ignoreInvalid(CheckedSchema),
    ordem: z
      .enum(["recentes", "titulo", "numero"])
      .transform((sort) => SORTS[sort])
      .catch("recent"),
    pagina: DigitsSchema.pipe(CatalogPageSchema).catch(1),
  })
  .transform(
    (params): CatalogQuery => ({
      text: params.busca,
      publisherCollection: params.colecao,
      year: params.ano,
      binding: params.encadernacao,
      editorial: params.linha,
      preSale: params["pre-venda"],
      pending: params.pendentes,
      sort: params.ordem,
      page: params.pagina,
    }),
  );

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
  const query = CatalogParamsSchema.parse(params);
  const [options, result] = await Promise.all([
    catalog.filterOptions(),
    catalog.searchPublications(query),
  ]);
  const { sort: _sort, page: _page, ...criteria } = query;
  const searched = Object.values(criteria).some((value) => value !== undefined);
  const found = result.items.length > 0;
  const hrefFor = (page: number) => pageHref(params, page);

  if (result.total === 0 && !searched) return <EmptyCatalogNotice />;

  return (
    <div className="flex flex-col gap-6">
      <CatalogFilters options={options}>
        {found && <PublicationTotal count={result.total} />}
      </CatalogFilters>
      {result.total === 0 && <NoResultsNotice />}
      {result.total > 0 && !found && (
        <BeyondEndNotice href={hrefFor(1)} totalPages={result.totalPages} />
      )}
      {found && (
        <>
          <PublicationGrid items={result.items} />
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
function pageHref(params: UrlParams, page: number): string {
  const { pagina: _current, ...others } = params;
  if (page === 1) return UrlUtils.href("/", others);
  return UrlUtils.href("/", { ...others, pagina: String(page) });
}
