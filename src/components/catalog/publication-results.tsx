import type { ObjectId } from "mongodb";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { BeyondEndNotice } from "@/components/catalog/beyond-end-notice";
import { CatalogFilters } from "@/components/catalog/catalog-filters";
import { EmptyCatalogNotice } from "@/components/catalog/empty-catalog-notice";
import { EmptyListNotice } from "@/components/catalog/empty-list-notice";
import { FollowCollectionButton } from "@/components/catalog/follow-collection-button";
import { NoFollowedNotice } from "@/components/catalog/no-followed-notice";
import { NoResultsNotice } from "@/components/catalog/no-results-notice";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { PublicationTotal } from "@/components/catalog/publication-total";
import { Pagination } from "@/components/pagination/pagination";
import { LIST_PARAMS, LIST_QUERY_SCHEMAS } from "@/config/list-params";
import { LIST_SCOPES } from "@/config/list-scopes";
import { Session } from "@/lib/session";
import { type UrlParams, UrlUtils } from "@/lib/url-utils";
import type { CatalogScope } from "@/server/schemas/catalog/catalog-query";
import { getServices } from "@/server/services";
import type { FollowService } from "@/server/services/follow/follow-service";

type PublicationResultsProps = {
  searchParams: Promise<UrlParams>;
  /** O Catalog inteiro ou uma lista pessoal. */
  scope: CatalogScope;
};

/**
 * Os filtros, o total com a ordem, a grade e a paginação das Publications
 * da lista pedidas no endereço. Lê o banco a cada visita: fica dentro de
 * `<Suspense>` na página. Numa lista pessoal, o Visitor é levado a
 * `/entrar`, que o traz de volta a este endereço depois de entrar. Em
 * "Publicações", com uma coleção da editora escolhida, o User ganha no
 * topo "Acompanhar coleção" ou "Deixar de acompanhar".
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
  const [{ catalog, follows }, userId] = await Promise.all([
    getServices(),
    Session.currentUserId(),
  ]);
  const { path } = LIST_SCOPES[scope];
  if (scope !== "catalog" && userId === null) {
    const back = UrlUtils.href(path, params);
    redirect(UrlUtils.href("/entrar", { voltar: back }));
  }
  let query = LIST_QUERY_SCHEMAS[scope].parse(params);
  // o filtro "Tenho / Não tenho" lê a Collection de quem vê: sem User, sai
  if (userId === null) query = { ...query, owned: undefined };
  let followable: string | undefined;
  if (scope === "catalog") followable = query.publisherCollection;
  const [options, result, followed] = await Promise.all([
    catalog.filterOptions(scope, userId),
    catalog.searchPublications(query, userId),
    isFollowing(follows, userId, followable),
  ]);
  // a coleção só aparece nas opções se alguma Publication do Catalog a tem
  const followTarget = options.publisherCollections.find(
    ({ code }) => userId !== null && code === followable,
  );
  const { scope: _scope, sort: _sort, page: _page, ...criteria } = query;
  const searched = Object.values(criteria).some((value) => value !== undefined);
  const found = result.items.length > 0;
  const hrefFor = (page: number) => pageHref(path, params, page);

  if (result.total === 0 && !searched) {
    if (scope === "catalog") return <EmptyCatalogNotice />;
    return <EmptyListNotice scope={scope} />;
  }
  // a "Próxima compra" vazia por falta de coleção acompanhada explica como acompanhar uma
  let noneFollowed = false;
  if (query.nextPurchase && result.total === 0 && userId !== null) {
    noneFollowed = !(await follows.followsAny(userId));
  }

  return (
    <div className="flex flex-col gap-6">
      {followTarget && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{followTarget.name}</h2>
          <FollowCollectionButton
            code={followTarget.code}
            name={followTarget.name}
            numbered={followTarget.numbered}
            followed={followed}
          />
        </div>
      )}
      <CatalogFilters
        options={options}
        scope={scope}
        signedIn={userId !== null}
      >
        {found && <PublicationTotal count={result.total} scope={scope} />}
      </CatalogFilters>
      {noneFollowed && <NoFollowedNotice />}
      {result.total === 0 && !noneFollowed && <NoResultsNotice href={path} />}
      {result.total > 0 && !found && (
        <BeyondEndNotice href={hrefFor(1)} totalPages={result.totalPages} />
      )}
      {found && (
        <>
          <PublicationGrid
            items={result.items}
            scope={scope}
            signedIn={userId !== null}
          />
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

/** Se o User acompanha a coleção; sem User ou sem coleção, não. */
async function isFollowing(
  follows: FollowService,
  userId: ObjectId | null,
  code: string | undefined,
): Promise<boolean> {
  if (userId === null || code === undefined) return false;
  return follows.isFollowing(userId, code);
}

/** A mesma lista na página `page`, com os demais parâmetros; a primeira não leva `pagina`. */
function pageHref(path: string, params: UrlParams, page: number): string {
  const { [LIST_PARAMS.page]: _current, ...others } = params;
  if (page === 1) return UrlUtils.href(path, others);
  return UrlUtils.href(path, { ...others, [LIST_PARAMS.page]: String(page) });
}
