import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { PublicationGridSkeleton } from "@/components/catalog/publication-grid-skeleton";
import { PublicationResults } from "@/components/catalog/publication-results";
import { PageMain } from "@/components/page-main";

/** Publicações: a página inicial, com as Publications do Catalog em páginas. */
export default function CatalogPage({ searchParams }: PageProps<"/">) {
  const t = useTranslations("Catalog");
  return (
    <PageMain className="gap-6">
      <h1 className="text-2xl font-bold sm:text-[28px]">{t("title")}</h1>
      <Suspense fallback={<PublicationGridSkeleton />}>
        <PublicationResults searchParams={searchParams} scope="catalog" />
      </Suspense>
    </PageMain>
  );
}
