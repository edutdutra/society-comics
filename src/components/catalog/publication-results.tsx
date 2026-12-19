import { BookOpenIcon, SearchXIcon } from "lucide-react";
import { io } from "next/cache";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  CatalogParams,
  type SearchParams,
} from "@/components/catalog/catalog-params";
import { EmptyState } from "@/components/catalog/empty-state";
import { Pagination } from "@/components/catalog/pagination";
import { PublicationGrid } from "@/components/catalog/publication-grid";
import { buttonVariants } from "@/components/ui/button";
import { getServices } from "@/server/services";

/**
 * O total, a grade e a paginação das Publications pedidas no endereço. Lê
 * o banco a cada visita: fica dentro de `<Suspense>` na página.
 */
export async function PublicationResults({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  // Com o Partial Prefetching, os parâmetros podem chegar já na
  // pré-renderização; o driver do Mongo lê o relógio (`new Date()`), que
  // só pode rodar durante a requisição.
  await io();
  const { catalog } = await getServices();
  const result = await catalog.searchPublications(
    CatalogParams.toQuery(params),
  );
  const t = await getTranslations("Catalog");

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
            href={CatalogParams.pageHref(params, 1)}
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
        params={params}
      />
    </div>
  );
}
